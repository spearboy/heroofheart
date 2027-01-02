"""굽기와 재질. 높은 면수 모델의 법선, 색, 모서리, 그늘을 가까운 모델의 그림 칸에 굽는다(bake, 느림). 녹과 때와 물자국은 묶을 때 계산한다(shade, 빠름)"""
import time
import bpy
from forge import *
from bake import fill as spread                       # 조각 바깥을 가까운 색으로 채우는 함수(tools/char/bake.py)
PAD = 4; FAR = 20.                                    # 조각 둘레 여백(픽셀), 부품끼리 간섭하지 않게 떼어 놓는 간격(m)

def pack(rects, W, H=10 ** 6):
    """직사각형들을 폭 W 에 아래에서부터 채운다 → 자리, 쓴 높이"""
    sky = np.zeros(W, int); pos = [None] * len(rects)
    for i in sorted(range(len(rects)), key=lambda i: (-rects[i][1], -rects[i][0])):
        w, h = rects[i]; v = np.lib.stride_tricks.sliding_window_view(sky, w).max(1); x = int(v.argmin()); y = int(v[x])
        if y + h > H: return None, 0
        sky[x:x + w] = y + h; pos[i] = (x, y)
    return pos, int(sky.max())

def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='cycles'); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.render.threads_mode = 'FIXED'; s.render.threads = 6; s.world = bpy.data.worlds.new('w'); return s
def mesh(name, V, F, mat, N=None, uv=None, attr=()):
    V, F = np.asarray(V, np.float32), np.asarray(F, np.int32); m = bpy.data.meshes.new(name); m.vertices.add(len(V)); m.vertices.foreach_set('co', V.ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.ravel()); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(len(F)) * 3)
    m.update(calc_edges=True); m.materials.append(mat)
    for k, dom, ty, a in attr: q = m.attributes.new(k, ty, dom); q.data.foreach_set('vector' if ty == 'FLOAT_VECTOR' else 'color', np.asarray(a, np.float32).ravel())
    if uv is not None: m.uv_layers.new(name='uv').data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    if N is not None: m.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); m.normals_split_custom_set(np.asarray(N, np.float32).reshape(-1, 3).tolist())
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); return o

def bake(m, G=1.):
    """모델 하나를 굽는다 → 타일 묶음(dict). G: 전체 밀도 배율"""
    t0 = time.time(); L = {k: np.concatenate([e[k] for e in m.low]) for k in 'PNTidg'}; H = m.hi
    # 그림 칸: 가로로 눕히고 폭을 정해 채운다
    wh = np.array([(w, h) for w, h, _ in m.isl]); dn = np.array([d for *_, d in m.isl]) * G; rot = wh[:, 1] > wh[:, 0]; px = np.ceil(np.where(rot[:, None], wh[:, ::-1], wh) * dn[:, None]).astype(int).clip(2) + 2 * PAD
    W = int(max(px[:, 0].max(), np.sqrt((px[:, 0] * px[:, 1]).sum() * 1.15))); W += -W % 8; pos, Hh = pack([tuple(q) for q in px], W); Hh += -Hh % 8; pos = np.array(pos)
    def place(e):
        """그림 좌표(m) → 칸 안 픽셀(줄은 아래로)"""
        q = e['T'] * dn[e['i']][:, None, None]; r = rot[e['i']][:, None]; w = wh[e['i'], 0][:, None] * dn[e['i']][:, None]; x = np.where(r, q[..., 1], q[..., 0]); y = np.where(r, w - q[..., 0], q[..., 1]); return np.stack([x + PAD, px[e['i'], 1][:, None] - PAD - y], -1)
    s = scene(); s.cycles.use_denoising = False; F = lambda n: np.arange(n * 3).reshape(-1, 3); off = lambda g: np.stack([g * FAR, g * 0, g * 0], -1)
    img = bpy.data.images.new('b', W, Hh, float_buffer=True, alpha=True); img.colorspace_settings.name = 'Non-Color'; keep = ~L['d']; Lk = {k: v[keep] for k, v in L.items()}
    uv = (place(Lk) + pos[Lk['i']][:, None]) / [W, Hh]; uv[..., 1] = 1 - uv[..., 1]
    def new_mat(name): q = bpy.data.materials.new(name); q.use_nodes = True; return q, q.node_tree.nodes, q.node_tree.links
    lm, nd, _ = new_mat('low'); t = nd.new('ShaderNodeTexImage'); t.image = img; nd.active = t
    low = mesh('low', (Lk['P'] + off(Lk['g'].astype(float))[:, None]).reshape(-1, 3), F(keep.sum()), lm, Lk['N'], uv)
    hm, nd, ln = new_mat('hi'); out = nd['Material Output']; em = nd.new('ShaderNodeEmission'); ln.new(em.outputs[0], out.inputs[0]); src = {}
    for k in ('col', 'prm', 'pos'): a = nd.new('ShaderNodeAttribute'); a.attribute_name = k; src[k] = a.outputs['Vector' if k == 'pos' else 'Color']
    geo = nd.new('ShaderNodeNewGeometry'); mad = nd.new('ShaderNodeVectorMath'); mad.operation = 'MULTIPLY_ADD'; ln.new(geo.outputs['Normal'], mad.inputs[0]); mad.inputs[1].default_value = mad.inputs[2].default_value = (.5,) * 3; src['nor'] = mad.outputs[0]
    bv = nd.new('ShaderNodeBevel'); bv.samples = 8; bv.inputs[0].default_value = .012; dt = nd.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; ln.new(bv.outputs[0], dt.inputs[0]); ln.new(geo.outputs['Normal'], dt.inputs[1]); src['edge'] = dt.outputs['Value']
    n = np.cumsum([0] + [len(h['V']) for h in H]); hv = np.concatenate([h['V'] for h in H]); hg = np.concatenate([np.full(len(h['V']), h['g'], float) for h in H]); hf = np.concatenate([h['F'] + o for h, o in zip(H, n)]); q = np.concatenate([h['m'] for h in H]); one = np.ones((len(q), 1))
    hi = mesh('hi', hv + off(hg), hf, hm, attr=[('col', 'FACE', 'FLOAT_COLOR', np.c_[q[:, :3], one]), ('prm', 'FACE', 'FLOAT_COLOR', np.c_[q[:, 3:5], q[:, 5:] / 32, one]), ('pos', 'POINT', 'FLOAT_VECTOR', hv + 20)])
    hi.data.polygons.foreach_set('use_smooth', np.ones(len(hf), bool)); hi.data.set_sharp_from_angle(angle=np.radians(38)); buf = np.empty(W * Hh * 4, np.float32)
    def go(ty, spp, src_, dst, **k):
        s.cycles.samples = spp
        for o in bpy.context.scene.objects: o.select_set(o in (src_, dst))
        bpy.context.view_layer.objects.active = dst; bpy.ops.object.bake(type=ty, margin=0, use_clear=True, **k); img.pixels.foreach_get(buf); return buf.reshape(Hh, W, 4)[::-1].copy()
    sel = dict(use_selected_to_active=True, cage_extrusion=m.thick, max_ray_distance=m.thick * 2.4); c = {'n': go('NORMAL', 8, hi, low, **sel)[..., :3]}
    for k, spp in (('col', 8), ('prm', 1), ('pos', 1), ('nor', 4), ('edge', 8)): ln.new(src[k], em.inputs[0]); c[k] = go('EMIT', spp, hi, low, **sel)[..., :3]
    s.world.light_settings.distance = .16; c['ao'] = go('AO', 32, hi, low, **sel)[..., 0]
    # 넓은 그늘: 부품을 제자리에 모으고 면 그대로의 법선으로 바닥, 벽과 함께 굽는다
    bpy.data.objects.remove(hi); bpy.data.objects.remove(low); s.world.light_settings.distance = .7; flat = mesh('flat', Lk['P'].reshape(-1, 3), F(keep.sum()), lm, uv=uv); quad = lambda n, *p: mesh(n, p, [(0, 1, 2), (0, 2, 3)], new_mat(n)[0])
    if (~keep).any(): mesh('dup', L['P'][~keep].reshape(-1, 3), F((~keep).sum()), new_mat('dup')[0])
    if m.floor: quad('floor', (-9, -.002, 9), (9, -.002, 9), (9, -.002, -9), (-9, -.002, -9))
    if m.wall: quad('wall', (-9, -9, -.002), (9, -9, -.002), (9, 19, -.002), (-9, 19, -.002))
    c['sc'] = go('AO', 32, None, flat)[..., 0]
    hit = c['pos'][..., 0] > 1; c = {k: spread(v, hit, 10) for k, v in c.items()}; 
    far = {k: np.concatenate([e[k] for e in m.far]) for k in 'PNTi'} if m.far else None; tile = dict(px=px, pos=pos, floor=m.floor, dens=dn.min(), **{'c_' + k: v.astype(np.float16) for k, v in c.items()})
    for a, e in (('low', L), ('far', far)):
        if e is not None: tile |= {a + '_P': e['P'].astype(np.float32), a + '_N': e['N'].astype(np.float32), a + '_T': place(e).astype(np.float32), a + '_i': e['i'].astype(np.int32)}
    print(f"  {m.name}: 가까이 {len(L['P'])}면, 멀리 {0 if far is None else len(far['P'])}면, 높은 면수 {len(hf)}, 그림 {px.prod(1).sum() / 1000:.0f}천 픽셀, 못 맞힌 칸 {1 - hit.sum() / max(1, raster_area(uv, W, Hh)):.1%}, {time.time() - t0:.1f}초", flush=True); return tile
def raster_area(uv, W, H): a = uv * [W, H]; return abs((a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0])).sum() / 2

# ── 재질: 텍셀마다 색, 거칠기, 금속, 높이
rgb = lambda *c: np.array(c, float)
mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]
def shade(d):
    """구운 타일 → 색, 법선, 그늘과 거칠기와 금속 그림"""
    c = {k[2:]: v.astype(float) for k, v in d.items() if k[:2] == 'c_'}; dens = float(d['dens']); floor = int(d['floor'])
    sh = c['ao'].shape; P = c['pos'].reshape(-1, 3) - 20.; N = unit(c['nor'].reshape(-1, 3) * 2 - 1); E = clamp((1 - c['edge'][..., 0].ravel()) / .2); occ = (c['ao'] * (.25 + .75 * c['sc'])).ravel(); k = np.round(c['prm'][..., 2].ravel() * 32).astype(int); col = c['col'].reshape(-1, 3).copy(); r = c['prm'][..., 0].ravel().copy(); mt = c['prm'][..., 1].ravel().copy(); h = np.zeros(len(P)); O = clamp(.12 + .88 * occ)
    is_ = lambda *n: np.isin(k, [KIND[x] for x in n]); side = 1 - abs(N[:, 1]); up = ss(.4, .9, N[:, 1]); cav = clamp((.72 - occ) * 1.7)
    n1, n2, n3 = fbm(P, 7, 3, 1), fbm(P, 34, 3, 3), fbm(P, min(190, dens * .35), 2, 5); streak = fbm(P * [1, .06, 1], 42, 3, 7); low = ss(max(1e-6, min(.32, .22 * np.ptp(P[:, 1]))), .0, P[:, 1]) * floor   # 평평한 판(갑판)은 높이가 0 이라 나눗셈이 깨진다
    rust = lerp(rgb(.150, .052, .017), rgb(.048, .020, .011), clamp(n3 * 1.6 - .3)[:, None]); grime = rgb(.017, .0145, .012); mud = rgb(.070, .058, .046)
    q = is_('paint', 'cast', 'zinc')                                             # 칠한 쇠, 주물, 아연판: 모서리부터 벗겨져 녹이 슨다
    if q.any():
        cast = is_('cast'); zinc = is_('zinc'); w = E * .55 + n2 * .75 + .12 * low - .1 * cast - .12 * zinc; chip = ss(.70, .77, w) * q; halo = ss(.54, .74, w) * q; run_ = ss(.55, .78, streak) * side * q
        col = np.where(q[:, None], col * (.78 + .46 * n1)[:, None], col); col = mix(col, col * 1.7 + .012, E * .55 * cast); col = mix(col, rust * .8 + col * .3, halo * .55); col = mix(col, rust, chip); col = mix(col, lerp(grime, rust, .45), run_ * .6)
        sp = noise(P, 60, 2) * zinc; col = mix(col, col * (.8 + .5 * sp)[:, None], zinc * 1.); r = r + q * (.14 * (n2 - .5) + .10 * run_) + chip * .34 + .1 * halo; mt = mt * (1 - chip) * (1 - .6 * halo); h += q * (-.0005 * chip + .00005 * n3 + .00025 * (n1 - .5)) + cast * .00042 * (n3 - .5)
    q = is_('steel', 'brass')
    if q.any():
        br = is_('brass'); sc = ss(.62, .75, noise(P, 420, 4)) * .5; pat = ss(.45, .70, n2 + cav * .45 - E * .3)
        col = np.where(q[:, None], col * (.8 + .4 * n2)[:, None], col); col = mix(col, clamp(col * 1.5 + .03), E * .6 * q); col = mix(col, rgb(.055, .095, .072), pat * br * .75); col = mix(col, rust, pat * ~br * q * .55); r = r + q * (.2 * (n2 - .5) + .08 * sc) + q * pat * .3; mt = mt * (1 - q * pat * .75); h += q * .00008 * sc
    for a, nm in enumerate(('woodx', 'woody', 'woodz')):                          # 나뭇결: 결 방향으로 길게 늘인 잡음
        q = is_(nm)
        if not q.any(): continue
        X = P * np.where(np.arange(3) == a, 1.6, 46.); g = fbm(X, 1, 3, 11); f = fbm(X, 3.1, 2, 12); crack = ss(.86, .97, 1 - abs(fbm(X, .55, 3, 13) * 2 - 1)) * ss(.45, .62, n1); worn = ss(.55, .9, E * .6 + n2 * .7)
        v = col * (.52 + .72 * g + .28 * (f - .5))[:, None]; grey = col.mean(1, keepdims=True) * 1.25; v = mix(v, v * .55 + grey * .5, .35 + .5 * (n1 - .3)); v = mix(v, col * 1.9 + .02, worn * .35); v = mix(v, grime, crack * .85); col = np.where(q[:, None], v, col); r = r + q * (.18 * (g - .5) + .12 * crack); h += q * (.0007 * (g - .5) + .0003 * (f - .5) - .0012 * crack)
    q = is_('stone')
    if q.any():
        pit = ss(.66, .80, n3 * .7 + n2 * .35); soot = ss(.50, .80, fbm(P * [1, .12, 1], 13, 3, 7) * .75 + n1 * .3) * side; v = col * (.62 + .55 * n1 + .35 * (n2 - .4))[:, None]; v = mix(v, v * 1.35 + .012, E * .55); v = mix(v, v * .55, pit * .6); v = mix(v, rgb(.022, .021, .020), soot * .5); v = mix(v, rgb(.034, .040, .024), up * ss(.5, .66, n1) * .45); col = np.where(q[:, None], v, col); r = r + q * .15 * (n2 - .5); h += q * (.0016 * (n2 - .5) + .0006 * (n3 - .5) - .0012 * pit - .002 * E * ss(.5, .7, n2))
    q = is_('cloth')
    if q.any():
        w = .5 + .5 * sin(P[:, 0] * 900) * sin((P[:, 1] + P[:, 2]) * 900); v = col * (.66 + .5 * n1 + .12 * w)[:, None]; v = mix(v, v * .55, ss(.52, .78, streak) * .55 * side ** 2); v = mix(v, v * .55, ss(.42, .66, fbm(P, 2.6, 3, 17)) * .6); col = np.where(q[:, None], v, col); h += q * (.004 * (fbm(P * [1, .3, .3], 9, 2, 15) - .5) + .0002 * w)
    q = is_('plain', 'ink', 'leaf')
    if q.any(): col = np.where(q[:, None], col * (.84 + .32 * n2)[:, None], col); fl = ss(.60, .68, n2 * .8 + n3 * .25) * is_('ink'); col = mix(col, col * .35 + rust * .3, fl * .8); r = r + q * .12 * (n2 - .5)
    q = is_('card')
    if q.any(): wet = ss(.07, .01, P[:, 1] + (n1 - .5) * .12); v = col * (.80 + .34 * n1)[:, None] * (.96 + .08 * sin(P[:, 0] * 700))[:, None]; v = mix(v, v * .42, wet * .85); v = mix(v, v * .6, ss(.62, .70, n1) * .4); v = mix(v, v * 1.35 + .02, E * .4); col = np.where(q[:, None], v, col); h += q * .0012 * (n1 - .5)
    q = is_('leather')                                                            # 가죽: 잔주름과 닳아 밝아진 모서리, 갈라진 자국
    if q.any(): cr = ss(.80, .95, 1 - abs(fbm(P, 34, 3, 21) * 2 - 1)); v = col * (.66 + .42 * n1 + .26 * n2)[:, None]; v = mix(v, col * 2.1 + rgb(.035, .022, .012), clamp(E * .75 + .3 * ss(.6, .8, n2)) * .5); v = mix(v, v * .45, cr * .5); col = np.where(q[:, None], v, col); r = r + q * (.22 * (n2 - .5) + .12 * cr); h += q * (.00035 * (n3 - .5) - .0007 * cr + .001 * (n1 - .5))
    q = is_('paper')                                                              # 종이: 누렇게 바랜 얼룩과 손때 묻은 가장자리
    if q.any(): st_ = ss(.52, .74, n1 * .75 + n2 * .3); v = col * (.86 + .2 * n1 + .08 * (n3 - .5))[:, None]; v = mix(v, v * rgb(.70, .56, .40), st_ * .6); v = mix(v, v * rgb(.55, .42, .30), clamp(E * 1.2 + cav * .5) * .55); col = np.where(q[:, None], v, col); r = r + q * .1 * (n2 - .5); h += q * (.0008 * (n1 - .5) + .00012 * (n3 - .5))
    q = is_('rope')
    if q.any(): col = np.where(q[:, None], mix(col * (.55 + .65 * n2 + .3 * (n3 - .5))[:, None], grime, ss(.55, .8, n1) * .45), col); h += q * .0009 * (n3 - .5)
    q = is_('dust')                                                               # 톱밥: 알갱이마다 다른 밝기
    if q.any(): g = noise(P, min(260, dens * .55), 9); v = col * (.45 + .55 * g + .35 * n3 + .3 * (n1 - .5))[:, None]; col = np.where(q[:, None], v, col); h += q * (.003 * (g - .5) + .002 * (n3 - .5))
    q = is_('brand')                                                              # 불에 달군 쇠로 눌러 찍은 무늬: 바탕보다 꺼지고 군데군데 닳았다
    if q.any(): w = ss(.60, .78, n2 * .8 + n3 * .3); v = col * (.6 + .6 * n2 + .3 * (n3 - .5))[:, None]; v = mix(v, rgb(.10, .062, .038), w * .75); col = np.where(q[:, None], v, col); r = r + q * .1 * w; h += q * (-.0024 + .0012 * w + .0006 * (n3 - .5))
    glow, glass = is_('glow'), is_('glass', 'shop'); n = ~(glow | glass)
    col = mix(col, grime, cav * .55 * n); col = mix(col, mud, low * (.25 + .5 * n1) * n * .7); r = r + (.25 * cav + .22 * low) * n; r = np.where(glass, r + .35 * cav, r); mt = mt * (1 - .8 * cav * n) * (1 - .5 * low * n)
    col = col * np.where(n, 1.3 * (.66 + .34 * ss(.0, .8, occ)), 1)[:, None]; mt = np.where(is_('cloth'), c['prm'][..., 1].ravel(), mt)   # 천의 금속 값은 가게마다 다른 색을 입힐 자리라는 표시
    col = np.where(glow[:, None], c['col'].reshape(-1, 3) * ((.5 + .5 * ss(0, .6, occ)) * (.72 + .5 * n1) * (1 - .35 * ss(.5, .8, streak)))[:, None], col); O = np.maximum(O, .2)
    if glow.any():                                                               # 밤빛 표시(그늘 0)를 글씨와 창살 위로 다섯 칸 넓힌다. 반 크기 그림에서 글씨 둘레가 꺼지지 않게. 어두운 색은 어차피 빛나지 않는다
        g = np.where(glow, mt + 1, 0).reshape(sh)
        for i in range(20): g = np.maximum(g, np.roll(g, 1 - i % 2 * 2, i // 2 % 2))
        g = g.ravel(); O = np.where(g, 0, O); mt = np.where(g, g - 1, mt)
    # 잔무늬 높이 → 법선에 더한다
    H2 = h.reshape(sh); dx = (np.roll(H2, -1, 1) - np.roll(H2, 1, 1)) * dens / 2; dy = (np.roll(H2, -1, 0) - np.roll(H2, 1, 0)) * dens / 2; b = c['n'] * 2 - 1; b = unit(np.stack([b[..., 0] - np.clip(dx, -.7, .7), b[..., 1] + np.clip(dy, -.7, .7), np.maximum(b[..., 2], .15)], -1))
    v = clamp(col); srgb = np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055); u8 = lambda a: (clamp(a) * 255 + .5).astype(np.uint8)
    return dict(color=u8(srgb).reshape(*sh, 3), normal=u8(b * .5 + .5), orm=u8(np.stack([O, clamp(r, .05, 1), clamp(mt)], -1)).reshape(*sh, 3))
