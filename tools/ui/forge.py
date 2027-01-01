"""UI 강철 부품을 만든다: 2차원 모양 → 깎인 높이 지도 → Blender Cycles 로 강철 렌더링 → assets/ui/*.webp
사용: tools/.venv/Scripts/python.exe tools/ui/forge.py [이름 …] [--fast]
글자 모양은 src/letters.js 가 그린다(글꼴 파일을 쓰지 않는다). 결과는 투명 배경이고, 불빛은 _glow 로 따로 저장해 화면에서 심장처럼 뛰게 한다."""
import json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'assets', 'ui'); FAST = '--fast' in sys.argv
RNG = np.random.default_rng(7)


def letters(text, gap=7, T=16, U=13.5):
    js = f"import {{line}} from {json.dumps('file:///' + os.path.join(ROOT, 'src', 'letters.js').replace(os.sep, '/'))};console.log(JSON.stringify(line({json.dumps(text)},{gap},{T},{U})))"
    return json.loads(subprocess.run(['node', '--input-type=module', '-e', js], capture_output=True, check=True).stdout)


class Art:
    """모양 도화지. 3배로 그려 줄인다"""
    def __init__(s, w, h):
        s.w, s.h, s.k = w, h, 3
        s.im = Image.new('L', (w * 3, h * 3)); s.d = ImageDraw.Draw(s.im)

    def poly(s, p, v=255): s.d.polygon([(x * s.k, y * s.k) for x, y in p], fill=v); return s

    def text(s, t, x, y, k, **o):
        L = letters(t, **o)
        for p in L['polys']:
            a = sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))
            s.poly([(x + q[0] * k, y + q[1] * k) for q in p], 255 if a > 0 else 0)
        return L['w'] * k

    def arr(s): return np.asarray(s.im.resize((s.w, s.h), Image.LANCZOS), np.float32) / 255


def blur(a, r):
    if r <= 0: return a
    n = int(r * 3) + 1; k = np.exp(-np.arange(-n, n + 1) ** 2 / (2 * r * r)); k /= k.sum()
    b = np.pad(a, n, mode='edge')
    b = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), 0, b) if a.shape[0] < 200 else sum(k[i] * b[i:b.shape[0] - 2 * n + i] for i in range(2 * n + 1))
    return sum(k[i] * b[:, i:b.shape[1] - 2 * n + i] for i in range(2 * n + 1))


def noise(h, w, s, oct=4):
    o = np.zeros((h, w), np.float32); a = 1
    for i in range(oct):
        c = max(1.5, s / 2 ** i); g = RNG.normal(size=(int(h / c) + 3, int(w / c) + 3)).astype(np.float32)
        o += a * np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC)); a *= .55
    return o / 1.6


def dist(m, r):
    """가장자리까지의 거리(r 픽셀까지). 옆 칸에서 1 또는 √2 를 더해 퍼뜨리는 방식"""
    d = np.where(m > .5, 1e3, 0.).astype(np.float32); d = np.pad(d, 1)
    for _ in range(int(r) + 2):
        n = d.copy()
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy or dx: np.minimum(n, np.roll(d, (dy, dx), (0, 1)) + (dy * dy + dx * dx) ** .5, out=n)
        n[0] = n[-1] = 0; n[:, 0] = n[:, -1] = 0; d = n
    return np.minimum(d[1:-1, 1:-1] - .5 + np.clip(m, 0, 1) * .5, r)


def cracks(h, w, cx, cy, n, reach, width=1.6):
    """(cx,cy)에서 뻗는 갈라진 금"""
    im = Image.new('L', (w * 2, h * 2)); d = ImageDraw.Draw(im)
    def go(x, y, a, L, wd, dep):
        while L > 0 and wd > .5:
            a += RNG.normal() * .42; s = RNG.uniform(7, 19); nx, ny = x + np.cos(a) * s, y + np.sin(a) * s
            d.line([x * 2, y * 2, nx * 2, ny * 2], fill=255, width=max(1, int(wd * 2)))
            if dep and RNG.random() < .2: go(nx, ny, a + RNG.choice([-1, 1]) * RNG.uniform(.5, 1.1), L * .45, wd * .7, dep - 1)
            x, y = nx, ny; L -= s; wd *= .975
    for i in range(n): go(cx, cy, i / n * 6.283 + RNG.normal() * .2, reach * RNG.uniform(.45, 1), width * RNG.uniform(.8, 1.4), 2)
    return np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255


def render(name, m, bev=7, depth=9, crack=None, heat=None, tilt=0, wear=1., tone=(.06, .064, .07), rust=.3, spp=80, q=88, power=1.6):
    """m 모양(0~1), bev 모깎기 폭, crack 달아오른 금(0~1), heat 달아오른 넓은 면(0~1)"""
    import bpy
    h, w = m.shape
    d = dist(m, bev); u = np.clip(d / bev, 0, 1)
    z = depth * blur(u, .9)                                           # 칼날처럼 곧게 깎은 모서리. 면마다 빛을 다르게 받는다
    z += (u > .98) * (noise(h, w, 46) * .55 + noise(h, w, 13) * .28) * wear * blur((u > .98).astype(np.float32), 2)   # 망치 자국
    s = np.zeros((h, w), np.float32)
    im = Image.new('L', (w, h)); g = ImageDraw.Draw(im)              # 긁힌 자국
    for _ in range(int(w * h / 5200 * wear)):
        x, y, a, L = RNG.uniform(0, w), RNG.uniform(0, h), RNG.normal(-.5, .5), RNG.exponential(26)
        g.line([x, y, x + np.cos(a) * L, y + np.sin(a) * L], fill=int(RNG.uniform(60, 220)))
    s = np.asarray(im, np.float32) / 255; z -= s * .32
    chip = (noise(h, w, 9, 3) > 1.05) & (u < .8); z -= blur(chip.astype(np.float32), 1) * 1.3 * wear   # 모서리 이 나감
    c = crack if crack is not None else np.zeros((h, w), np.float32); z -= blur(c, .8) * 4.2
    H = heat if heat is not None else np.zeros((h, w), np.float32)
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    co = np.stack([xs - w / 2 + .5, h / 2 - ys - .5, z], -1).reshape(-1, 3) / 100
    me = bpy.data.meshes.new('m'); me.vertices.add(h * w); me.vertices.foreach_set('co', co.ravel())
    k = (m > .02); f = k[:-1, :-1] | k[1:, :-1] | k[:-1, 1:] | k[1:, 1:]; iy, ix = np.nonzero(f); a = iy * w + ix
    idx = np.stack([a, a + w, a + w + 1, a + 1], -1).ravel(); n = len(a)
    me.loops.add(n * 4); me.loops.foreach_set('vertex_index', idx.astype(np.int32)); me.polygons.add(n)
    me.polygons.foreach_set('loop_start', np.arange(n, dtype=np.int32) * 4); me.polygons.foreach_set('loop_total', np.full(n, 4, np.int32)); me.polygons.foreach_set('use_smooth', np.ones(n, bool)); me.update()
    edge = np.clip((blur(z, 1) - blur(z, 5)) * .5, 0, 1) * (u > .3)     # 튀어나온 모서리는 닳아서 밝다
    cav = np.clip((blur(z, 5) - z) * .5, 0, 1)
    col = np.stack([np.full((h, w), t, np.float32) for t in tone], -1)
    rs = np.clip(noise(h, w, 60) * .6 + noise(h, w, 8) * .3 - .35 + cav, 0, 1)[..., None] * rust
    col = col * (1 + noise(h, w, 30)[..., None] * .16) * (1 - rs) + np.array([.10, .045, .022]) * rs
    col = col + edge[..., None] * np.array([.42, .41, .40]) + s[..., None] * .05; col *= (1 - .7 * cav[..., None])
    rough = np.clip(.40 + noise(h, w, 22) * .08 + rs[..., 0] * .5 - edge * .16 + cav * .3, .16, .95)
    em = np.clip(c * 1.6 + H, 0, 2)
    def attr(nm, v):
        t = me.attributes.new(nm, 'FLOAT_COLOR', 'POINT'); o = np.ones((h * w, 4), np.float32); o[:, :3] = v.reshape(h * w, -1); t.data.foreach_set('color', o.ravel())
    attr('col', np.clip(col, .004, 1)); attr('rgh', np.repeat(rough[..., None], 3, -1)); attr('emi', np.repeat(em[..., None], 3, -1))
    ob = bpy.data.objects.new('m', me); sc.collection.objects.link(ob)
    mt = bpy.data.materials.new('steel'); mt.use_nodes = True; N = mt.node_tree; b = N.nodes['Principled BSDF']; b.inputs['Metallic'].default_value = .92
    def at(nm):
        t = N.nodes.new('ShaderNodeAttribute'); t.attribute_name = nm; return t
    N.links.new(at('col').outputs['Color'], b.inputs['Base Color']); N.links.new(at('rgh').outputs['Fac'], b.inputs['Roughness'])
    r = N.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = .05; e[0].color = (0, 0, 0, 1); e[1].position = 1; e[1].color = (1, .55, .17, 1)
    for p_, c_ in ((.3, (.32, .012, .002, 1)), (.62, (1, .10, .012, 1))): x = e.new(p_); x.color = c_
    N.links.new(at('emi').outputs['Fac'], r.inputs['Fac']); N.links.new(r.outputs['Color'], b.inputs['Emission Color']); es = b.inputs['Emission Strength']
    me.materials.append(mt)
    def light(x, y, zz, sx, sy, p, cl):
        l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy, l.color = sx, sy, p, cl; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o)
        o.location = (x, y, zz)
        from mathutils import Vector
        o.rotation_euler = (Vector((x * .15, 0, 0)) - Vector((x, y, zz))).to_track_quat('-Z', 'Y').to_euler(); return o
    W, S = w / 100, max(w, h) / 100; P = S * S
    L = [light(-W * .3, S * .8, S * .35, S * 1.5, S * .18, 40 * P, (.80, .90, 1)), light(W * .55, S * .45, S * .8, S * .5, S * .5, 9 * P, (1, .93, .84)), light(0, -S * .8, S * .22, S * 1.4, S * .12, 3.4 * P, (1, .42, .2))]
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.30, .36, .44, 1); bg.inputs[1].default_value = .16
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(w, h) / 100; co_ = bpy.data.objects.new('c', cam); sc.collection.objects.link(co_); co_.location = (0, 0, 20); sc.camera = co_
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24 if FAST else spp; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.cycles.max_bounces = 5
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 7
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    os.makedirs(OUT, exist_ok=True); tmp = os.path.join(ROOT, 'test', 'out', f'_{name}.png'); sc.render.filepath = tmp
    es.default_value = .0; bpy.ops.render.render(write_still=True); base = np.asarray(Image.open(tmp).convert('RGBA'), np.float32) / 255
    base[..., 3] = np.clip(m, 0, 1); Image.fromarray((base * 255).astype(np.uint8)).save(os.path.join(OUT, name + '.webp'), quality=q, alpha_quality=92, method=6)
    if em.max() > 0:                                                    # 불빛만 켠 그림: 금에서 새어 나온 빛이 강철에 비친다
        es.default_value = power; bg.inputs[1].default_value = 0
        for o in L: o.hide_render = True
        bpy.ops.render.render(write_still=True); g = np.asarray(Image.open(tmp).convert('RGB'), np.float32) / 255 * np.clip(m, 0, 1)[..., None]
        g = 1 - (1 - np.clip(g, 0, 1)) * (1 - np.clip(np.stack([blur(g[..., i], 5) for i in range(3)], -1) * .7 + np.stack([blur(g[..., i], 20) for i in range(3)], -1) * .8, 0, 1))
        al = g.max(-1); rgb = g / np.maximum(al, 1e-3)[..., None]
        Image.fromarray((np.dstack([np.clip(rgb, 0, 1), al]) * 255).astype(np.uint8)).save(os.path.join(OUT, name + '_glow.webp'), quality=q, alpha_quality=92, method=6)
    os.remove(tmp)
    print(name, w, h, [f'{f} {os.path.getsize(os.path.join(OUT, f)) // 1024}KB' for f in (name + '.webp', name + '_glow.webp') if os.path.exists(os.path.join(OUT, f))], flush=True)


HEART = [(0, -.42), (.30, -.86), (.72, -.86), (1, -.52), (1, -.06), (0, 1), (-1, -.06), (-1, -.52), (-.72, -.86), (-.30, -.86)]   # 글자와 같은 각으로 깎은 심장


def octo(cx, cy, rx, ry=None, k=.3):
    ry = ry or rx; a, b = 1 - 2 * k, 1
    return [(cx + x * rx, cy + y * ry) for x, y in ((-a, -b), (a, -b), (b, -a), (b, a), (a, b), (-a, b), (-b, a), (-b, -a))]


def heart(a, cx, cy, rx, ry, v=255): return a.poly([(cx + x * rx, cy + y * ry) for x, y in HEART], v)


def core(W, H, cx, cy, rx, ry):
    """달아오른 심장: 가운데가 가장 뜨겁고 표면은 식어 갈라진 쇳물"""
    x, y = (np.arange(W)[None] - cx) / rx, (np.arange(H)[:, None] - cy) / ry; m = heart(Art(W, H), cx, cy, rx, ry).arr()
    skin = np.clip(noise(H, W, rx * .5) * .55 + noise(H, W, rx * .16) * .3 + .1, 0, 1)
    return m, m * np.clip(1.12 - np.hypot(x, y) * .62 - skin * .62, .12, 1.1)


def logo():
    """HEART / OF / HERO 석 줄. HERO 의 O 가 심장을 품는다"""
    W, H = (1130, 660); a = Art(W, H); o = dict(T=18.5, U=15.5, gap=6); x0, wide = 52, 1026
    k1 = wide / letters('HEART', **o)['w']; k2 = wide / letters('HERO', **o)['w']; y1 = 22; y2 = H - 24 - 100 * k2; ym = (y1 + 100 * k1 + y2) / 2
    a.text('HEART', x0, y1, k1, **o); a.text('HERO', x0, y2, k2, **o)
    ko = .36; wo = letters('OF', **o)['w'] * ko; xo = x0 + wide / 2 - wo / 2; a.text('OF', xo, ym - 50 * ko, ko, **o)
    for x, y in ((x0, xo - 30), (xo + wo + 30, x0 + wide)): a.poly([(x + 5, ym - 4), (y, ym - 4), (y - 5, ym + 4), (x, ym + 4)])   # 글자 사이를 잇는 칼금 두 줄
    m = a.arr()
    cx, cy = x0 + (letters('HER', **o)['w'] + o['gap'] + 4 + 43) * k2, y2 + 50 * k2    # O 한가운데가 심장이다
    hm, hh = core(W, H, cx, cy + 5, 21 * k2, 25.9 * k2); m = np.maximum(m, hm)
    r = np.hypot(np.arange(W)[None] - cx, (np.arange(H)[:, None] - cy) / 1.38)
    c = cracks(H, W, cx, cy, 7, 460, 1.7) * np.clip(1.15 - r / 430, 0, 1) * (m > .5) * (1 - hm) * (np.arange(H)[:, None] > y2 - 6)   # 금은 HERO 줄에서만 번진다
    rim = np.clip(1 - np.abs(r - 25.5 * k2) / (8 * k2), 0, 1) ** 2 * .34 * (1 - hm) * np.clip(noise(H, W, 20) * .5 + .7, 0, 1)
    print('heart at', round(cx / W, 4), round(cy / H, 4), 'k', round(k1, 3), round(k2, 3))
    render('logo', m, bev=15, depth=13, crack=c, heat=hh + rim, rust=.22, tone=(.06, .065, .074), wear=.7)


def heartcore():                                                                    # 체력 옆에서 뛰는 심장
    W = 220; a = Art(W, W); a.poly(octo(110, 110, 104)); a.poly(octo(110, 110, 76), 0); m = a.arr()
    hm, hh = core(W, W, 110, 113, 47, 45); render('heart', np.maximum(m, hm), bev=11, depth=10, heat=hh, rust=.15, tone=(.08, .086, .095), wear=.7)


def slot():                                                                         # 스킬 칸. 글자 ㅇ 과 같은 팔각
    W = 180; a = Art(W, W); a.poly(octo(90, 90, 84)); a.poly(octo(90, 90, 65), 0)
    for q in (0, 1): a.poly([(90 - 12, 4 + q * 172), (90 + 12, 4 + q * 172), (90, 24 + q * 132)])
    render('slot', a.arr(), bev=8, depth=8, rust=.15, tone=(.08, .086, .095), wear=.7)


def ring():                                                                         # 미니맵 테두리
    W = 400; a = Art(W, W); a.poly(octo(200, 200, 194)); a.poly(octo(200, 200, 172), 0)
    for x, y in ((200, 14), (386, 200), (200, 386), (14, 200)): a.poly([(x - 15, y), (x, y - 15), (x + 15, y), (x, y + 15)])
    render('ring', a.arr(), bev=9, depth=8, rust=.2, wear=.7)


def frame():                                                                        # 창 테두리(9조각으로 늘인다. 귀퉁이 44)
    W = 280; a = Art(W, W); c = 26
    def box(i, v): a.poly([(i + c, i), (W - i - c, i), (W - i, i + c), (W - i, W - i - c), (W - i - c, W - i), (i + c, W - i), (i, W - i - c), (i, i + c)], v)
    box(3, 255); box(12, 0)
    for sx in (0, 1):
        for sy in (0, 1):
            f = lambda x, y: ((W - x) if sx else x, (W - y) if sy else y)
            a.poly([f(30, 3), f(44, 3), f(44, 12), f(34, 18), f(18, 34), f(12, 44), f(3, 44), f(3, 30)], 255)
    render('frame', a.arr(), bev=5, depth=6, rust=.25, wear=.5)


def plate():                                                                        # 메뉴 단추. 왼쪽 60, 오른쪽 60 을 남기고 가운데만 늘인다
    W, H = 640, 92; a = Art(W, H); a.poly([(6, 8), (W - 6, 8), (W - 40, H - 8), (24, H - 8)]); m = a.arr()
    c = cracks(H, W, 30, H * .6, 6, 330, 1.5) * np.clip(1 - np.arange(W)[None] / 380, 0, 1)
    ed = np.clip(1 - np.abs(np.arange(H)[:, None] - (H - 14)) / 9, 0, 1) * np.clip(1.1 - np.arange(W)[None] / W, .25, 1) * .5
    render('plate', m, bev=9, depth=8, crack=c * m, heat=ed * m * np.clip(noise(H, W, 22) * .5 + .8, 0, 1), rust=.22, tone=(.055, .06, .068), wear=.42)


def bar():                                                                          # 체력바 테두리. 양 끝 40 을 남기고 늘인다
    W, H = 520, 48; a = Art(W, H); a.poly([(2, 4), (W - 2, 4), (W - 22, H - 4), (12, H - 4)]); a.poly([(17, 13), (W - 24, 13), (W - 32, H - 13), (24, H - 13)], 0)
    render('bar', a.arr(), bev=5, depth=6, rust=.15, tone=(.08, .086, .095), wear=.5)


JOBS = {'logo': logo, 'heart': heartcore, 'slot': slot, 'ring': ring, 'frame': frame, 'plate': plate, 'bar': bar}
if __name__ == '__main__':
    for j in [x for x in sys.argv[1:] if x in JOBS] or JOBS: JOBS[j]()
