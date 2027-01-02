"""시민 100종과 적 3종이 함께 쓰는 스킨 메시 묶음을 만든다:  python tools/char/people.py [그림폴더]
결과: assets/people.glb (게임용), tools/char/blend/people.blend (고칠 수 있는 원본). CHAR_OUT=폴더 를 주면 GLB 를 그 폴더에 쓰고 blend 는 건너뛴다(CHAR_BLEND=1 이면 함께 쓴다)
거리 단계는 셋(n_ 가까이, m_ 중간, f_ 멀리)이고 머리만 넷째 c_body 가 더 있다: 얼굴을 가까이 잡는 배우가 쓰는, 줄이지 않은 머리. 표정 모양키 열둘(_E0~_E11, 이름과 배율은 extras.face), 이, 두 배로 촘촘한 제 그림(people_fa, people_fb)을 갖고 게임에서는 src/peopleSkin.js 의 liveFace 가 쓴다.
c_body 를 손봐도 무리가 쓰는 메시와 그림은 글자 하나 달라지면 안 된다(견주기: python -I tools/char/glbsame.py 옛파일 새파일)
몸 하나(보통 남자)를 기준으로 옷과 머리를 만들고, 여자/체중/노인/놀람은 정점마다 이동량(델타)으로 넣는다.
좌표는 게임과 같다: 미터, y 위, z 앞, 원점 골반. 뼈는 src/people.js 의 관절 13개와 그 사이 보조 뼈 12개"""
import copy, math, os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE)
import bpy, mh, kit, bake
from kit import *
mh.UA, mh.FA = .28, .25                                  # 시민 팔 길이(src/peopleParts.js DIM). 영웅과 다르다
T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:5.1f}s]', *a, flush=True)
TH, SH, UA = .43, .42, .28; SHX = .185                   # 어깨 관절은 게임보다 2cm 바깥에 묶고, 게임에서 그만큼 옮긴다(src/peopleSkin.js OFF)

# ───────────────────────── 보기 ─────────────────────────
def show(files, out, eyes, size, gap=.8, spp=20, row=99, dz=0.):
    """test/people_dump.mjs 가 뽑은 정점을 게임 셰이더와 같은 색 계산으로 그린다"""
    import json, struct, io
    from PIL import Image
    kit.reset(); kit.lights(); w = bpy.context.scene.world.node_tree.nodes['Background'].inputs; w[0].default_value = (.42, .46, .52, 1); b = open(os.path.join(ROOT, 'assets', 'people.glb'), 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); ims = []
    for i, im in enumerate(j['images']): v = j['bufferViews'][im['bufferView']]; p = f'{out}.{i}.png'; Image.open(io.BytesIO(b[28 + n + v['byteOffset']:][:v['byteLength']])).convert('RGB').save(p); q = bpy.data.images.load(p); q.colorspace_settings.name = 'Non-Color'; q.pack(); ims.append(q); os.remove(p)
    m = bpy.data.materials.new('p'); m.use_nodes = True; N, K = m.node_tree.nodes, m.node_tree.links; B = N['Principled BSDF']; at = lambda k: (lambda x: (setattr(x, 'attribute_name', k), x)[1])(N.new('ShaderNodeAttribute')); tx = [N.new('ShaderNodeTexImage') for _ in ims]; sp = []
    for t, im in zip(tx, ims): t.image = im; x = N.new('ShaderNodeSeparateColor'); K.new(t.outputs[0], x.inputs[0]); sp.append(x)
    def mx(a, b_, f): x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; K.new(a, x.inputs[6]); K.new(b_, x.inputs[7]); K.new(f, x.inputs[0]); return x.outputs[2]
    def ma(op, a, b_): x = N.new('ShaderNodeMath'); x.operation = op; [K.new(q, x.inputs[i]) if hasattr(q, 'links') else setattr(x.inputs[i], 'default_value', q) for i, q in enumerate((a, b_))]; return x.outputs[0]
    ca, cb, cc = at('Ca'), at('Cb'), at('Cc'); col = mx(mx(ca.outputs[0], cb.outputs[0], sp[0].outputs[1]), cc.outputs[0], sp[0].outputs[2]); sc = N.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; K.new(col, sc.inputs[0]); K.new(ma('MULTIPLY', ma('MULTIPLY', sp[0].outputs[0], 1.6), ma('ADD', ma('MULTIPLY', at('ao').outputs[2], .6), .4)), sc.inputs[3]); K.new(sc.outputs[0], B.inputs['Base Color'])
    pa, pb, pc = at('Pa'), at('Pb'), at('Pc'); pr = N.new('ShaderNodeSeparateColor'); K.new(mx(mx(pa.outputs[0], pb.outputs[0], sp[0].outputs[1]), pc.outputs[0], sp[0].outputs[2]), pr.inputs[0]); K.new(ma('MULTIPLY', ma('MULTIPLY', pr.outputs[0], sp[1].outputs[2]), 2.), B.inputs['Roughness']); K.new(pr.outputs[1], B.inputs['Metallic']); K.new(sc.outputs[0], B.inputs['Emission Color']); K.new(ma('MULTIPLY', pr.outputs[2], 1.4), B.inputs['Emission Strength'])
    cm = N.new('ShaderNodeCombineColor'); K.new(sp[1].outputs[0], cm.inputs[0]); K.new(ma('SUBTRACT', 1., sp[1].outputs[1]), cm.inputs[1]); cm.inputs[2].default_value = 1; nm = N.new('ShaderNodeNormalMap'); K.new(cm.outputs[0], nm.inputs[1]); K.new(nm.outputs[0], B.inputs['Normal']); m.use_backface_culling = False
    old = bpy.data.materials.new('o'); old.use_nodes = True; x = old.node_tree.nodes.new('ShaderNodeAttribute'); x.attribute_name = 'Ca'; old.node_tree.links.new(x.outputs[0], old.node_tree.nodes['Principled BSDF'].inputs['Base Color']); old.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .78
    k = 0; X = []
    for f in files: X += [(f, o) for o in json.load(open(f + '.json'))]
    cols = min(row, len(X))
    for k, (f, o) in enumerate(X):
        D = np.memmap(f + '.bin', np.uint8, 'r'); g = lambda q, t, c: np.frombuffer(D[q[0]:q[0] + q[1] * 4].tobytes(), t).reshape(-1, c); at_ = np.array([((k % cols) - (cols - 1) / 2) * gap, 0, -(k // cols) * dz])
        for q in o['meshes'] + o['rigid']:
            P, F = g(q['P'], '<f4', 3) + at_, g(q['F'], '<u4', 3)
            if not len(F): continue
            u, i = np.unique(F, return_inverse=True); F = i.reshape(-1, 3); P = P[u]; me = bpy.data.meshes.new('m'); me.from_pydata(P.tolist(), [], F.tolist()); L = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', L); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); ob = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(ob)
            def attr(nm, v, ty='FLOAT_COLOR'): a_ = me.attributes.new(nm, ty, 'POINT'); a_.data.foreach_set('color' if ty == 'FLOAT_COLOR' else 'value', np.asarray(v, np.float32).ravel())
            if 'N' in q:
                me.materials.append(m); uv = g(q['uv'], '<f4', 2)[u]; uv = np.stack([uv[:, 0], 1 - uv[:, 1]], -1); me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[L].astype(np.float32).ravel()); C = g(q['C'], '<f4', 12)[u].reshape(-1, 3, 4)
                for i, nm in enumerate('abc'): al = C[:, i, 3]; attr('C' + nm, np.c_[C[:, i, :3], al * 0 + 1]); attr('P' + nm, np.c_[al % 1, (al >= 1) & (al < 2), al >= 2, al * 0 + 1])
                attr('ao', g(q['ao'], '<f4', 1)[u], 'FLOAT'); me.normals_split_custom_set_from_vertices(g(q['N'], '<f4', 3)[u].tolist())
            else: me.materials.append(old); attr('Ca', np.c_[g(q['C'], '<f4', 3)[u], u * 0 + 1])
    fl = kit.obj('floor', np.array([[-30, -.001, -30], [-30, -.001, 30], [30, -.001, 30], [30, -.001, -30.]]), [(0, 1, 2, 3)], kit.mat('f', (.20, .21, .23), .9)); kit.shoot(out, eyes, size, spp)
if __name__ == '__main__' and len(sys.argv) > 2 and sys.argv[1] == 'show':
    # show 그림.jpg 덤프,덤프 "눈x,y,z,보는점x,y,z,화각;..." 가로x세로 간격 [한 줄 사람 수, 줄 사이]
    o = sys.argv[2:]; ev = [(lambda v: (tuple(v[:3]), tuple(v[3:6]), v[6]))([float(x) for x in e.split(',')]) for e in o[2].split(';')]; show(o[1].split(','), o[0], ev, tuple(int(x) for x in o[3].split('x')), float(o[4]) if len(o) > 4 else .8, 20, int(o[5]) if len(o) > 5 else 99, float(o[6]) if len(o) > 6 else 0.); sys.exit()

# ───────────────────────── 뼈 ─────────────────────────
JN = ['hips', 'chest', 'head', 'shL', 'elL', 'shR', 'elR', 'hipL', 'knL', 'anL', 'hipR', 'knR', 'anR']
BN = ['hips', 'spine', 'chest', 'neck', 'head'] + [b + S for S in 'LR' for b in ('shH', 'sh', 'elH', 'el', 'wr', 'hipH', 'hip', 'knH', 'kn', 'an')]
BI = {n: i for i, n in enumerate(BN)}
HALF = {'spine': ('hips', 'chest'), 'neck': ('chest', 'head'), **{h + S: (a if a in ('hips', 'chest') else a + S, b + S) for S in 'LR' for h, a, b in (('shH', 'chest', 'sh'), ('elH', 'sh', 'el'), ('hipH', 'hips', 'hip'), ('knH', 'hip', 'kn'))}}
def rot(x=0, y=0, z=0):
    """three.js 의 XYZ 오일러와 같다: Rx·Ry·Rz"""
    c, s = math.cos, math.sin; X = np.array([[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]]); Y = np.array([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]]); Z = np.array([[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]]); return X @ Y @ Z
def mat4(R, p): M = np.eye(4); M[:3, :3] = R; M[:3, 3] = p; return M
def bones(J):
    """관절 13개의 월드 행렬 → 뼈 25개. 보조 뼈는 두 관절의 가운데 회전(게임 쪽 계산과 같아야 한다)"""
    out = {}
    for n in BN:
        if n in HALF:
            a, b = J[HALF[n][0]], J[HALF[n][1]]; la, lb = (np.linalg.norm(m[:3, :3], axis=0) for m in (a, b)); c = a[:3, :3] / la + b[:3, :3] / lb; out[n] = mat4(c / np.linalg.norm(c, axis=0) * (la + lb) / 2, b[:3, 3])
        else: out[n] = J['el' + n[2] if n[:2] == 'wr' else n]
    return np.stack([out[n] for n in BN])
def pose(arm=.24, el=.12, leg=.02):
    """묶는 자세: 팔을 조금 벌리고 선 자세"""
    J = {'hips': mat4(np.eye(3), (0, 0, 0)), 'chest': mat4(np.eye(3), (0, .1, 0)), 'head': mat4(np.eye(3), (0, .5, 0))}
    for S, s in (('L', 1), ('R', -1)):
        J['sh' + S] = mat4(rot(z=s * arm), (s * SHX, .405, 0)); J['el' + S] = J['sh' + S] @ mat4(rot(x=-el), (0, -UA, 0))
        J['hip' + S] = mat4(rot(z=s * leg), (s * .086, -.05, 0)); J['kn' + S] = J['hip' + S] @ mat4(np.eye(3), (0, -TH, 0)); J['an' + S] = J['kn' + S] @ mat4(rot(z=-s * leg), (0, -SH, 0))
    return J
JB = pose(); BIND = bones(JB); BINV = np.linalg.inv(BIND)
def deform(V, W, M):
    P = np.c_[V, np.ones(len(V))]; return np.einsum('nb,bij,nj->ni', W, M, P)[:, :3]
def split_half(W):
    """부모와 자식이 겹치는 만큼을 보조 뼈로"""
    for h, (a, b) in HALF.items():
        m = np.minimum(W[:, BI[a]], W[:, BI[b]]); W[:, BI[h]] += 2 * m; W[:, BI[a]] -= m; W[:, BI[b]] -= m
    return W

# ───────────────────────── 몸 ─────────────────────────
RACE = (.45, .40, .15)
def face_m():
    s = mh.macro(1, muscle=.58, weight=.46, race=RACE, ideal=.7)
    s.update({'head/head-oval': .3, 'head/head-fat-decr': .25, 'chin/chin-bones-incr': .25, 'chin/chin-prominent-incr': .2, 'nose/nose-width2-decr': .3, 'nose/nose-point-width-decr': .2, 'eyebrows/eyebrows-trans-down': .15, 'eyebrows/eyebrows-trans-forward': .2, 'neck/neck-scale-horiz-incr': .1}); s.update(mh.lr('cheek/*-cheek-bones-incr', .3)); s.update(mh.lr('eyes/*-eye-scale-incr', .15)); return s
def face_f():
    s = mh.macro(0, muscle=.42, weight=.42, race=RACE, ideal=.8)
    s.update({'head/head-oval': .5, 'chin/chin-width-decr': .3, 'chin/chin-height-decr': .1, 'nose/nose-width2-decr': .4, 'nose/nose-point-width-decr': .4, 'nose/nose-scale-vert-decr': .15, 'nose/nose-volume-decr': .3, 'mouth/mouth-lowerlip-volume-incr': .3, 'mouth/mouth-upperlip-volume-incr': .25}); s.update(mh.lr('cheek/*-cheek-bones-incr', .25)); s.update(mh.lr('eyes/*-eye-scale-incr', .35)); return s
class Body:
    def __init__(s, spec):
        H = mh.human(spec, 1.0); V = H['V']; B = {b.name: b for b in H['bones']}; n0 = H['names']; g = lambda *k: H['W'][:, [i for i, n in enumerate(n0) if n in k]].sum(1); s.H = H
        raw = lambda q: (H['M'][q][0] - (H['M']['thigh_l'][0] + H['M']['thigh_r'][0]) / 2) * H['s'] + [0, -.05, -.015]
        W = np.zeros((len(V), 25)); t = ss(-.02, .22, V[:, 1]); core = g('pelvis', 'spine', 'chest', 'clL', 'clR')
        W[:, 0] = core * (1 - t); W[:, 2] = core * t; W[:, 3] = g('neck'); W[:, 4] = g('head')
        for S in 'LR':
            W[:, BI['sh' + S]] = g('sh' + S); W[:, BI['el' + S]] = g('el' + S); W[:, BI['wr' + S]] = g('wr' + S, *[f'f{i}{k}{S}' for i in range(5) for k in 'abc'])
            W[:, BI['hip' + S]] = g('hip' + S); W[:, BI['kn' + S]] = g('kn' + S); W[:, BI['an' + S]] = g('an' + S, 'to' + S)
        for S in 'LR':                                                                                              # 무릎: 높이만으로 매끈하게 넘긴다. 그래야 깊이 굽혀도 접히지 않는다
            t = W[:, BI['hip' + S]] + W[:, BI['kn' + S]]; y = V[:, 1] - B['kn' + S].p[1]; m = abs(y) < .16; k = ss(.09, -.09, y); W[m, BI['hip' + S]] = (t * (1 - k))[m]; W[m, BI['kn' + S]] = (t * k)[m]
        s.W = split_half(W)
        # 손: 힘을 뺀 채 반쯤 쥔 모양을 굽는다
        R1 = {}; P1 = {}
        for S, sg in (('L', -1), ('R', 1)):
            par0 = B['wr' + S]
            for i, (a, b_, c_) in enumerate(((.42, .62, .42), (.52, .72, .48), (.62, .80, .52), (.70, .85, .55), (0, 0, 0))):
                Rp, pp, bp = par0.R, par0.p, par0
                for k, ang in zip('abc', (a, b_, c_)):
                    b = B[f'f{i}{k}{S}']; loc = bp.R.T @ (b.p - bp.p); rl = bp.R.T @ b.R
                    q = rot(z=sg * ang) if i < 4 else rot(*{'a': (.489 * .55, sg * -.246 * .55, sg * .364 * .55), 'b': (-.02, 0, sg * -.1), 'c': (.2, 0, sg * -.2)}[k])
                    pn = pp + Rp @ loc; Rn = Rp @ q @ rl; R1[b.name], P1[b.name] = Rn, pn; Rp, pp, bp = Rn, pn, b
        X = V.copy()
        for n in R1: b = B[n]; w = H['W'][:, H['ix'][n]]; A = R1[n] @ b.R.T; X += w[:, None] * ((V - b.p) @ A.T + P1[n] - V)
        # 인체 자세 → 묶는 자세
        J = {'hips': mat4(np.eye(3), (0, 0, 0)), 'chest': mat4(np.eye(3), (0, .1, 0)), 'head': mat4(np.eye(3), (0, .5, 0)), **{n + S: mat4(B[n + S].R, B[n + S].p) for S in 'LR' for n in ('sh', 'el', 'hip', 'kn', 'an')}}
        s.neck, s.headj = raw('neck_01'), raw('head'); s.J = J; s.X = deform(X, s.W, bones(JB) @ np.linalg.inv(bones(J)))

# ───────────────────────── 재단 ─────────────────────────
ARM = [BI[n + S] for S in 'LR' for n in ('sh', 'elH', 'el', 'wr')]; ARMH = [BI['shHL'], BI['shHR']]
armw = lambda A: A[:, ARM].sum(1) + .5 * A[:, ARMH].sum(1)
class Sh:
    """천 조각: P 점, F 삼각형, A 점마다 따라다니는 값(뼈 25, 여성 이동 3, 체중 이동 3)"""
    def __init__(s, P, F, A): s.P, s.F, s.A = np.asarray(P, float), np.asarray(F, int), np.asarray(A, float)
    def take(s, m):
        F = s.F[m]; u, i = np.unique(F, return_inverse=True); return Sh(s.P[u], i.reshape(-1, 3), s.A[u])
    def clip(s, fn):
        """fn(P, A) >= 0 인 쪽만 남긴다. 걸친 삼각형은 경계에서 자른다"""
        d = fn(s.P, s.A); d = np.where(abs(d) < 1e-6, 1e-6, d); P, A = list(s.P), list(s.A); F = []; cut = {}
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cut: t = d[a] / (d[a] - d[b]); cut[k] = len(P); P.append(s.P[a] + (s.P[b] - s.P[a]) * t); A.append(s.A[a] + (s.A[b] - s.A[a]) * t)
            return cut[k]
        for f in s.F:
            q = []
            for i in range(3):
                a, b = f[i], f[(i + 1) % 3]
                if d[a] > 0: q.append(a)
                if d[a] * d[b] < 0: q.append(mid(a, b))
            for k in range(1, len(q) - 1): F.append((q[0], q[k], q[k + 1]))
        return Sh(P, F, A).take(slice(None))
    def loops(s):
        """열린 가장자리를 차례대로"""
        E = {}; seen = set(map(tuple, np.concatenate([s.F[:, [0, 1]], s.F[:, [1, 2]], s.F[:, [2, 0]]]).tolist()))
        for a, b in seen:
            if (b, a) not in seen: E[a] = b
        out = []
        while E:
            a = next(iter(E)); L = [a]
            while True:
                b = E.pop(L[-1], None)
                if b is None or b == a: break
                L.append(b)
            if len(L) > 5: out.append(np.array(L))
        return out
    def loop(s, fn): return max((L for L in s.loops() if fn(s.P[L].mean(0))), key=len)
    def extrude(s, L, rings, A=None):
        """가장자리 L 에서 고리를 이어 붙인다. 마지막 고리를 돌려준다"""
        n = len(L); base = s.A[L]
        for k, p in enumerate(rings):
            m = len(s.P); N = m + np.arange(n); s.P = np.concatenate([s.P, p]); s.A = np.concatenate([s.A, base if A is None else A(p, base)]); a, b, c, d = L, np.roll(L, -1), np.roll(N, -1), N
            s.F = np.concatenate([s.F, np.stack([b, a, d], -1), np.stack([b, d, c], -1)]); L = N
        return L
    def hem(s, L, th=.005, back=.018, flat=False):
        """단: 안쪽으로 접어 두께가 보이게"""
        p = s.P[L]
        for _ in range(3): p = .5 * p + .25 * (np.roll(p, 1, 0) + np.roll(p, -1, 0))
        if flat: c = p.mean(0); n = np.linalg.svd(p - c)[2][2]; p = p - np.outer((p - c) @ n, n)
        s.P[L] = p; c = p.mean(0); inn = np.isin(s.F, L).any(1); q = s.P[np.setdiff1d(np.unique(s.F[inn]), L)].mean(0); d = unit(np.cross(p - c, np.roll(p, -1, 0) - c).sum(0)); d = d * np.sign((q - c) @ d); r = c - p; r -= np.outer(r @ d, d); r = unit(r); return s.extrude(L, [p + r * th * .6 - d * th * .5, p + r * th, p + r * th * 1.6 + d * back])
    def relax(s, n, k=.5, m=None):
        E = np.unique(np.sort(np.concatenate([s.F[:, [0, 1]], s.F[:, [1, 2]], s.F[:, [2, 0]]]), 1), axis=0); edge = np.zeros(len(s.P), bool)
        for L in s.loops(): edge[L] = 1
        w = (1. if m is None else m) * ~edge
        for _ in range(n):
            S_ = np.zeros_like(s.P); c = np.zeros(len(s.P)); np.add.at(S_, E[:, 0], s.P[E[:, 1]]); np.add.at(S_, E[:, 1], s.P[E[:, 0]]); np.add.at(c, E[:, 0], 1); np.add.at(c, E[:, 1], 1); s.P = s.P + (S_ / np.maximum(c, 1)[:, None] - s.P) * (k * w)[:, None]
        return s
def join(*L):
    o = np.cumsum([0] + [len(m.P) for m in L]); return Sh(np.concatenate([m.P for m in L]), np.concatenate([m.F + k for m, k in zip(L, o)]), np.concatenate([m.A for m in L]))
class Near:
    """가장 가까운 면에서 값을 옮겨 온다"""
    def __init__(s, P, F): s.t = bvh(P, F); s.P, s.F = P, F
    def __call__(s, Q, *vals, N=None):
        """N: 물어보는 점의 법선. 맞닿은 반대쪽 다리나 팔의 면을 집지 않게 한다"""
        B = np.zeros((len(Q), 3)); I = np.zeros(len(Q), int)
        for i, q in enumerate(Q):
            p, n, I[i], d = s.t.find_nearest(q.tolist())
            if N is not None and np.dot(n, N[i]) < .3: p, n, I[i], d = min(s.t.find_nearest_range(q.tolist(), d + .03), key=lambda h: h[3] + .02 * (1 - np.dot(h[1], N[i])))
            B[i] = p
        a, b, c = (s.P[s.F[I, k]] for k in range(3)); v0, v1, v2 = b - a, c - a, B - a; dot = lambda x, y: (x * y).sum(-1); d00, d01, d11, d20, d21 = dot(v0, v0), dot(v0, v1), dot(v1, v1), dot(v2, v0), dot(v2, v1); D = np.maximum(d00 * d11 - d01 * d01, 1e-16); v = (d11 * d20 - d01 * d21) / D; w = (d00 * d21 - d01 * d20) / D
        B = clamp(np.stack([1 - v - w, v, w], -1)); B /= B.sum(1, keepdims=True); s.face = I; return [np.einsum('nk,nk...->n...', B, x[s.F[I]]) for x in vals]
def deci(P, F, n, sym=False, keep=None):
    """삼각형 수를 n 개로 줄인다(Blender 축약). keep: 점마다 0~1, 클수록 남긴다"""
    if len(F) <= n: return P, F
    o = kit.obj('d', P, F); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / len(F); m.use_symmetry = sym; m.symmetry_axis = 'X'
    if keep is not None:
        g = o.vertex_groups.new(name='k')
        for i, w in enumerate(keep): g.add([i], float(1 - w), 'REPLACE')
        m.vertex_group = 'k'; m.vertex_group_factor = 1
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); V = np.zeros(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', V); T = np.zeros(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', T); bpy.data.objects.remove(o)
    V = V.reshape(-1, 3).astype(float); T = T.reshape(-1, 3); T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; u, i = np.unique(T, return_inverse=True); return V[u], i.reshape(-1, 3)

# ───────────────────────── 몸 네 가지를 한 위상으로 ─────────────────────────
say('인체'); macro = lambda sex, w: mh.macro(sex, muscle=.5, weight=w, race=RACE, ideal=.7)
fm, ff = face_m(), face_f(); bm, bf = Body(fm), Body(ff); H = bm.H; nb = 13380
def heavier(sex, f):
    a, b = ({**{k: v for k, v in f.items() if not k.startswith('macro')}, **macro(sex, w)} for w in (.5, 1.)); return Body(b).X - Body(a).X
bf.X[:, 1] -= .030 * (bf.W[:, 4] + .5 * bf.W[:, 3])                                       # 여자 목을 조금 짧게: 게임의 머리 관절은 하나뿐이다
FEM = bf.X - bm.X; FAT = (heavier(1, fm) + heavier(0, ff)) / 2
def group(g): return tri([H['F'][k] for k, x in enumerate(H['FG']) if x == g])
ATT = np.c_[bm.W, FEM, FAT]; TI = Sh(bm.X, group('helper-tights'), ATT).take(slice(None)); BO = Sh(bm.X, group('body'), ATT)
def expr(L):
    D = np.zeros((len(bm.X), 3))
    for t, w in L: i, d = mh.target(t); D[i] += d * w
    return np.where((bm.W[:, 4] + bm.W[:, 3] > .5)[:, None], D * H['s'], 0)
EXPR = np.c_[expr([(f'expression/units/{r}/{t}', w * .5) for r in ('caucasian', 'asian') for t, w in (('mouth-open', 1.0), ('eye-left-opened-up', .9), ('eye-right-opened-up', .9), ('eyebrows-left-up', 1.), ('eyebrows-right-up', 1.))]), expr([('head/head-age-incr', 1.)])]      # 놀람, 노인

# 얼굴 모양키 열둘: 영웅(build.py 의 KEYS)과 같은 이름, 같은 재료. 가장 가까이 잡는 얼굴(c_body)만 갖고 게임의 faceOf(src/models.js)가 움직인다. lookX, lookY 는 눈알 굴리기라 눈 조각에서 넣는다
FN = ['blinkL', 'blinkR', 'lookX', 'lookY', 'frown', 'up', 'sad', 'squint', 'smile', 'open', 'wide', 'round']
FKEY = dict(blinkL=[('eye-left-closure', 1)], blinkR=[('eye-right-closure', 1)], frown=[('eyebrows-left-down', 1), ('eyebrows-right-down', 1), ('nose-compression', .5)], up=[('eyebrows-left-up', .8), ('eyebrows-right-up', .8)], sad=[('eyebrows-left-inner-up', 1), ('eyebrows-right-inner-up', 1), ('mouth-depression', .8)],
            squint=[('eye-left-slit', .8), ('eye-right-slit', .8)], smile=[('mouth-corner-puller', 1)], open=[('mouth-open', .8)], wide=[('mouth-retraction', 1)], round=[('mouth-pursing', .9), ('mouth-protusion', .6)])
FACE = np.concatenate([expr([(f'expression/units/{r}/{t}', w * .5) for r in ('caucasian', 'asian') for t, w in FKEY[k]]) if k in FKEY else np.zeros((len(bm.X), 3)) for k in FN], 1); NA = 37 + FACE.shape[1]      # 점마다 따라다니는 값의 칸 수

# ── 몸통, 팔, 다리의 좌표
Tb = TI.take((armw(TI.A) < .5)[TI.F].all(1)); TCz = lambda y: np.interp(y, [-.15, 0, .15, .35, .5], [.012, .02, .02, .01, .0]); TC = lambda y: (0 * y, TCz(y))
T0b = Tube(bvh(Tb.P, Tb.F), np.eye(3), np.zeros(3), -.13, .46, .4, 60, 72, TC, (1.2, 1)); NT = Near(TI.P, TI.F)
def drape(ease, taper, top=.27, blurr=1.5, gap=0.):
    """가슴에서 아래로 늘어뜨린 천의 반지름 지도"""
    t = copy.copy(T0b); r = t.r + ease; ys = np.linspace(t.y0, t.y1, t.ny); dy = ys[1] - ys[0]
    for j in range(t.ny - 2, -1, -1):
        if ys[j] < top: r[j] = np.maximum(r[j], r[j + 1] - taper * dy)
    if gap: r = np.maximum(r, t.r + gap * ss(.10, .0, ys)[:, None])
    t.r = blur(r, blurr, 1.2); return t
def arm_coord(P):
    """팔을 따라 잰 길이(어깨 0, 손목 .53), 둘레 각(바깥 0, 안쪽 π), 축에서의 거리와 방향"""
    s = np.sign(P[:, 0]) + (P[:, 0] == 0); m = np.c_[s, s * 0 + 1, s * 0 + 1]; Q = P * m; a, b = JB['shL'], JB['elL']; qa, qb = (Q - a[:3, 3]) @ a[:3, :3], (Q - b[:3, 3]) @ b[:3, :3]; k = -qa[:, 1] > UA; l = np.where(k, UA - qb[:, 1], -qa[:, 1]); x = np.where(k, qb[:, 0], qa[:, 0]); z = np.where(k, qb[:, 2], qa[:, 2]); r = np.hypot(x, z)
    Rl = np.where(k[:, None, None], b[:3, :3], a[:3, :3]); d = np.einsum('nij,nj->ni', Rl, np.c_[x, 0 * x, z] / np.maximum(r, 1e-9)[:, None]) * m; return l, np.arctan2(z, x), r, d
LC = lambda y: (np.interp(y, [-.93, -.48, -.1], [.107, .100, .088]), np.interp(y, [-.93, -.70, -.48, -.1], [-.022, -.012, .008, .018]))
def leg_coord(P):
    s = np.sign(P[:, 0]) + (P[:, 0] == 0); cx, cz = LC(P[:, 1]); x, z = abs(P[:, 0]) - cx, P[:, 2] - cz; r = np.hypot(x, z); return -P[:, 1], np.arctan2(x, z), r, np.c_[s * x, 0 * x, z] / np.maximum(r, 1e-9)[:, None]
theta = lambda P: np.arctan2(P[:, 0], P[:, 2] - TCz(P[:, 1]))
def neckcut(c, dip=0.):
    """목둘레. c 가 작으면 목 앞의 공으로 도려낸 둥근 목, 크면 뒤는 목 뿌리이고 앞은 높이 c 까지"""
    if c < .3: return lambda P, A: np.where(P[:, 1] < .30, 1, np.linalg.norm(P - [0, .53 - dip * .5, .030 + dip * .5], axis=1) - c)
    return lambda P, A: np.where((P[:, 1] < .30) | (np.hypot(P[:, 0], P[:, 2]) > .16), 1, lerp(.516, c, ss(-.05, .085, P[:, 2])) - P[:, 1])
low = lambda c: abs(c[0]) < .05 and c[1] < .1
neckl = lambda c: abs(c[0]) < .05 and c[1] > .3
wrist = lambda S: lambda c: c[0] * (1 if S == 'L' else -1) > .12
ankle = lambda S: lambda c: c[0] * (1 if S == 'L' else -1) > .04 and c[1] < -.2
def shirt(ease=.012, taper=.2, hem=-.095, sleeve=.52, collar=.47, dip=0., arm=.010, armr=None, rel=3, vee=None, n=900, gap=.021):
    """윗옷 한 벌: 활동복에서 떼어 늘어뜨리고, 소매와 목을 자른다"""
    m = TI.take((TI.P[TI.F].mean(1)[:, 1] > -.17) | (armw(TI.A)[TI.F].mean(1) > .5)).clip(lambda P, A: np.where(armw(A) > .5, 1, P[:, 1] + .115))
    a = armw(m.A); D = drape(ease, taper, gap=gap if hem > -.115 else 0.); P = m.P; N = normals(P, m.F); t = (1 - ss(.05, .5, a)) * ss(.42, .34, P[:, 1]); L, al, r, d = arm_coord(P); aw = ss(.35, .8, a)
    Q = P + N * (lerp(ease, arm, ss(.2, .8, a)) * lerp(1, .35, ss(.44, .50, P[:, 1]) * (a < .5)))[:, None]; Q = lerp(Q, D(theta(P), P[:, 1]), t[:, None])
    if armr: Q = lerp(Q, P + d * (np.maximum(armr(L), r + arm * .7) - r)[:, None], aw[:, None])
    m.P = Q; m.relax(rel, .5); m.cuts = [lambda P, A: np.where(armw(A) > .5, sleeve - arm_coord(P)[0], 1), neckcut(collar, dip)] + [vee] * bool(vee) + [lambda P, A: np.where(armw(A) > .5, 1, P[:, 1] - hem)] * (hem > -.115); m.D, m.vee = D, bool(vee); return cutto(m, n) if n else m
def cutto(m, n):
    """넉넉히 자르고, 줄이고, 정확히 자른다. 그래야 단이 깨끗하다"""
    c, D, v = m.cuts, m.D, m.vee
    for f in c: m = m.clip(lambda P, A: f(P, A) + .02)
    m = slim(m, n)
    if v:                                                                                                          # 앞섶은 가운데를 먼저 갈라야 끝까지 트인다
        q = join(m.clip(lambda P, A: P[:, 0]), m.clip(lambda P, A: -P[:, 0])); _, i, k = np.unique(np.round(q.P, 5), axis=0, return_index=True, return_inverse=True); F = k.ravel()[q.F]; m = Sh(q.P[i], F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])], q.A[i])
    for f in c: m = m.clip(f)
    m.D = D; return m
def legs(m, y0=-.20):
    """맞닿은 허벅지에서 반대쪽 다리의 뼈를 집은 점을 바로잡는다. 가랑이 아래에서 이어진 덩어리마다 한쪽 다리다"""
    lab = np.arange(len(m.P)); lo = m.P[:, 1] < y0; F = m.F[lo[m.F].all(1)]
    while True:
        k = lab.copy(); q = lab[F].min(1)
        for c in range(3): np.minimum.at(k, F[:, c], q)
        if (k == lab).all(): break
        lab = k
    for l in np.unique(lab[F]):
        i = np.where((lab == l) & lo)[0]; g, b = 'LR' if m.P[i, 0].mean() > 0 else 'RL'
        for n in ('hipH', 'hip', 'knH', 'kn', 'an'): m.A[i, BI[n + g]] += m.A[i, BI[n + b]]; m.A[i, BI[n + b]] = 0
    m.legs = True; return m
def slim(m, n):
    """단을 접기 전에 n 삼각형으로 줄인다. 그래야 단이 깨끗하다"""
    P, F = deci(m.P, m.F, n); k = Sh(P, F, Near(m.P, m.F)(P, m.A, N=normals(P, F))[0]); k.D = getattr(m, 'D', None); return k
def cuffs(m, th=.004, back=.03):
    for S in 'LR': m.hem(m.loop(wrist(S)), th, back, True)
    return m
def skirtw(P, base=None, k0=.0, k1=-.16, wide=.11, lead=1.):
    """치마와 코트 자락: 아래로 갈수록 두 다리를 따라간다. 무릎 아래는 정강이도"""
    W = np.zeros((len(P), 25)); y = P[:, 1]; k = ss(k0, k1, y) * lead; wide = wide + .07 * ss(-.45, -.75, y); l = ss(-wide, wide, P[:, 0]); j = ss(-.36, -.60, y); W[:, 0] = 1 - k
    for S, w in (('L', l), ('R', 1 - l)): h = k * w; f = 2 * np.minimum(j, 1 - j); v = ss(-.05, -.2, y); W[:, BI['hipH' + S]] = h * (1 - v); W[:, BI['hip' + S]] = h * v * clamp(1 - j - f / 2); W[:, BI['knH' + S]] = h * v * f; W[:, BI['kn' + S]] = h * v * clamp(j - f / 2)
    n = NT(P, TI.A[:, 25:])[0]; n[:, [0, 2, 3, 5]] *= ss(-.75, -.1, y)[:, None]; n[:, [1, 4]] *= .3; return np.c_[W, n]
def attach(P, F, W=None):
    """새로 만든 모양에 가까운 몸의 뼈와 이동량을 붙인다. W: 뼈 이름 → 세기를 직접 정할 때"""
    m = Sh(P, F, NT(np.asarray(P, float), TI.A)[0])
    if W:
        m.A[:, :25] = 0
        for k, v in W.items(): m.A[:, BI[k]] = v
    return m
def trunk(P):
    """허리에 두르는 것: 가까운 팔을 따라가지 않게 몸통 뼈만"""
    A = NT(np.asarray(P, float), TI.A)[0]; A[:, ARM + ARMH] = 0; A[:, 2] += 1e-6; A[:, :25] /= A[:, :25].sum(1, keepdims=True); return A
def part(p, W=None):
    """kit.Part → 천 조각. 겹친 점은 합친다"""
    v = np.round(p.V, 6); u, i = np.unique(v, axis=0, return_inverse=True); F = i.ravel()[p.F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; return attach(u, F, W)

# ───────────────────────── 부품 목록 ─────────────────────────
# 색 번호. 사람마다 다른 색표를 갖는다(src/peopleSkin.js 와 같은 순서)
SKIN, HAIR, TOP, LOW, SHOE, SHIRT, HAT, ITEM, PACK, TIE, GLOVE, DARK, IRIS, LIP, WHITE, METAL = range(16)
class Mt:
    """면의 재질: 그림 칸, 좌표 함수, 색 a(바탕) b(그림의 초록 자리) c(그림의 파랑 자리)"""
    def __init__(s, reg, uv, a, b=DARK, c=METAL): s.reg, s.uv, s.a, s.b, s.c = reg, uv, a, b, c
PARTS = {}                                                                                                             # 이름 → (묶음, [조각], 가까이 삼각형 수, 중간, 멀리)
def tag(m, mt, other=None, pick=None):
    m.M = np.zeros(len(m.F), int); m.mats = [mt]
    if other: m.mats.append(other); m.M[pick[m.F].mean(1) > .5] = 1
    return m
def add(name, grp, pieces, n): PARTS[name] = (grp, pieces, *n)
def sub(m):
    """삼각형을 넷으로 나눈다"""
    k = {}; P, A, F = list(m.P), list(m.A), []
    def mid(a, b):
        q = (min(a, b), max(a, b))
        if q not in k: k[q] = len(P); P.append((m.P[a] + m.P[b]) / 2); A.append((m.A[a] + m.A[b]) / 2)
        return k[q]
    for a, b, c in m.F.tolist(): d, e, f = mid(a, b), mid(b, c), mid(c, a); F += [(a, d, f), (d, b, e), (f, e, c), (d, e, f)]
    return Sh(P, F, A)
UVT = lambda y0=.47, y1=-.15: lambda P: (abs(theta(P)) / pi, (y0 - P[:, 1]) / (y0 - y1))
UVA = lambda P: (lambda c: (abs(c[1]) / pi, c[0] / .56))(arm_coord(P))
UVL = lambda P: (lambda c: (abs(c[1]) / pi, (c[0] - .0) / .95))(leg_coord(P))
UVS = lambda y1: lambda P: (abs(theta(P)) / pi, (.07 - P[:, 1]) / (.07 - y1))
def tile(k=6., c=(0, 0, 0)):
    """무늬가 고른 재질: 가장 넓은 두 방향으로 펴고 거울처럼 되풀이한다"""
    tri_ = lambda x: 1 - abs(np.mod(x, 2) - 1); return lambda P: (tri_(P[:, 0] * k + P[:, 2] * k * .8 + 50.), tri_(P[:, 1] * k + P[:, 2] * k * .35 + 50.))
def top_(m, reg, sl, c=TOP, y1=-.15, a2=None, b=DARK):
    """몸통과 소매를 한 장으로. 허리 아래는 두 다리에 나눠 매단다"""
    a = armw(m.A); k = ss(.03, -.05, m.P[:, 1]) * (a < .3) * (y1 < -.16); W = skirtw(m.P); m.A[:, :25] = lerp(m.A[:, :25], W[:, :25], k[:, None]); return tag(m, Mt(reg, UVT(.47, y1), c, b), Mt(sl, UVA, c if a2 is None else a2, b), a)
def collar_(m, up=.027, out=.013, drop=.014, gap=.05, tip=.024, th=.0025):
    """셔츠 깃: 세웠다가 밖으로 접는다. 앞은 벌어진다"""
    L = m.loop(neckl); p = m.P[L]; c = p.mean(0); a = abs(np.arctan2(p[:, 0], p[:, 2] - c[2])); h = ss(gap, gap + .30, a)[:, None]; r = unit((p - c) * [1, 0, 1]); Y = np.array([0, 1., 0]); f = np.exp(-((a - .42) / .22) ** 2)[:, None]
    s = Sh(p.copy(), np.zeros((0, 3), int), m.A[L]); i = np.arange(len(L)); u = lambda o, y: p + r * o + Y * y; e = lambda x: x * h
    s.extrude(i, [u(e(.0), e(up * .5)), u(e(.001), e(up)), u(e(.005), e(up + .004)), u(e(out * .7), e(up - .004)), u(e(out) + .008 * f, e(up * .45 - drop) - tip * .5 * f), u(e(out + .003) + .010 * f, e(up * .25 - drop) - tip * f), u(e(out - th) + .006 * f, e(up * .25 - drop) - tip * f + .002), u(e(out * .55), e(up - .012))]); return s
def shell(fn, us, vs, W=None, close=True, flip=False):
    """fn(u, v) 격자. close 면 u 로 한 바퀴 이어진다"""
    u, v = np.meshgrid(us, vs); P = fn(u, v); n0, n1 = u.shape; F = grid(n0, n1, flip, close); m = Sh(P.reshape(-1, 3), F, np.zeros((n0 * n1, 31)));
    m.A = W(m.P) if callable(W) else attach(m.P, F, W).A; return m
def outward(m, c=None):
    """법선이 바깥을 보게"""
    g = np.cross(m.P[m.F[:, 1]] - m.P[m.F[:, 0]], m.P[m.F[:, 2]] - m.P[m.F[:, 0]]); q = m.P[m.F].mean(1); c = m.P.mean(0) if c is None else c
    if np.sum(g * (q - c)) < 0: m.F = m.F[:, ::-1]
    return m
say('옷'); PLAIN = Mt('plain', tile(), TOP)
# ── 윗옷 일곱 가지
m = shirt(.017, .16, -.098, .180, .098, 0., .012, lambda L: .060 + .055 * L, n=720); m.hem(m.loop(low)); cuffs(m, .004, .05); m.hem(m.loop(neckl), .004, .012); add('tee', 'top', [top_(m, 'knit', 'sl_plain')], (1300, 520, 170))
m = shirt(.010, .55, -.060, .150, .110, .024, .009, lambda L: .058 + .05 * L, n=760, gap=.017); DFEM = m.D; m.hem(m.loop(low)); cuffs(m, .004, .04); m.hem(m.loop(neckl), .0015, .006); add('fem', 'top', [top_(m, 'knit', 'sl_plain')], (1350, 520, 170))
m = shirt(.014, .16, -.108, .515, .482, 0., .010, lambda L: np.interp(L, [0, .1, .28, .46, .5, .52], [.062, .056, .050, .043, .036, .037])); m.hem(m.loop(low)); cuffs(m); add('shirt', 'top', [top_(m, 'shirt', 'sl_shirt'), tag(collar_(m), Mt('plain', tile(), TOP))], (1700, 620, 200))
def rib(m, L, r_, n=2):
    p = m.P[L]; c = p.mean(0); inn = np.setdiff1d(np.unique(m.F[np.isin(m.F, L).any(1)]), L); d = unit(c - m.P[inn].mean(0)); q = c - p; q -= np.outer(q @ d, d); rad = np.linalg.norm(q, axis=1)[:, None]; q = q / rad; k = rad * r_; return m.extrude(L, [p + q * k * .8 + d * .010, p + q * k + d * .022, p + q * k + d * .050, p + q * (k + .006) + d * .052, p + q * (k + .010) + d * .030])
m = shirt(.032, .05, -.066, .47, .474, 0., .018, lambda L: np.interp(L, [0, .1, .28, .44, .47], [.075, .068, .062, .058, .050]), 4, n=820); rib(m, m.loop(low), .035); [rib(m, m.loop(wrist(S)), .26) for S in 'LR']; hood = m.loop(neckl); hp = m.P[hood]
def cowl(m, L, big=1.):
    """목 뒤에 늘어진 모자"""
    p = m.P[L]; c = p.mean(0); r = unit((p - c) * [1, 0, 1]); b = ss(-.2, 1., -r[:, 2])[:, None] * big; Y = np.array([0, 1., 0]); u = lambda o, y: p + r * o + Y * y; s = Sh(p - r * .004 - Y * .012, np.zeros((0, 3), int), m.A[L]); s.extrude(np.arange(len(L)), [u(.020 + .018 * b, .000 - .030 * b), u(.030 + .046 * b, .014 - .010 * b), u(.027 + .050 * b, .030 + .026 * b), u(.012 + .030 * b, .040 + .044 * b), u(-.002 + .006 * b, .030 + .040 * b), u(-.006 - .002 * b, .004 + .010 * b), u(.002, -.02)]); return s
lace = [attach(*(lambda P: (P.reshape(-1, 3), grid(*P.shape[:2], False, True)))(np.stack([m.D(s * lerp(.16, .13, v) + .0 * v, lerp(.425, .30 + .02 * s, v), .010) + np.array([[.0028 * cos(a), 0, .0028 * sin(a)] for a in np.arange(4) * pi / 2]).reshape(4, 3)[j] for j in range(4) for v in np.linspace(0, 1, 6)]).reshape(4, 6, 3).transpose(1, 0, 2))) for s in (1, -1)]
add('hoodie', 'top', [top_(m, 'hoodie', 'sl_rib'), tag(cowl(m, hood), Mt('plain', tile(), TOP))] + [tag(outward(x), Mt('plain', tile(), WHITE)) for x in lace], (1900, 680, 220))
vee = lambda P, A: np.where((P[:, 2] > .02) & (P[:, 1] > .10), abs(P[:, 0]) - (P[:, 1] - .125) * .24, 1.)
def lapel(D, off, y0, y1, w0, w1, wmax, notch=.62, foot=0.):
    """재킷 앞깃: 앞섶을 따라 목 뒤까지 접힌 띠"""
    out = []
    for s in (1, -1):
        def f(u, v):
            y = lerp(y0, y1, v); x = lerp(w0, w1, v ** .9); w = wmax * ss(-.02, .55, v) * (1 - .30 * ss(notch, notch + .04, v)) * (1 - .25 * ss(.8, 1, v)); xx = x + u * w; z = ss(.86, 1, v); r = D.rad(np.arcsin(clamp(xx / .16)), y); a = np.arcsin(clamp(xx / np.maximum(r, .05), -.98, .98)); p = D(a * s, y, off + .008 * sin(pi * clamp(u * .9 + .05)) + .003); return p
        q = shell(f, np.linspace(-.12, 1, 5), np.r_[np.linspace(0, notch, 6), notch + .045, .8, 1], close=False); g = np.cross(q.P[q.F[:, 1]] - q.P[q.F[:, 0]], q.P[q.F[:, 2]] - q.P[q.F[:, 0]]); q.F = q.F if g[:, 2].sum() > 0 else q.F[:, ::-1]; out.append(q)
    return out
m = shirt(.018, .14, -.2, .508, .088, 0., .012, lambda L: np.interp(L, [0, .1, .28, .50], [.068, .060, .054, .048]), 3, vee, 950)
def tail(m, y1, flare, n, W=skirtw, back=.0):
    L = m.loop(low); p = m.P[L]; q = p - [0, 0, .015]; r = unit(q * [1, 0, 1]); a = np.arctan2(p[:, 0], p[:, 2]); y0 = p[:, 1].mean(); s = np.linspace(0, 1, n + 1)[1:]; R = [p + r * (flare * k ** .8 * abs(y1 - y0) + .004 * sin(a * 7 + 1) * k)[:, None] * 1 + np.array([0, (y1 - y0) * k, 0]) for k in s]; e = R[-1]; R += [e - r * .004 - [0, .001, 0], e - r * .008 + [0, .03, 0]]; m.extrude(L, R, lambda p, b: W(p)); return m
tail(m, -.165, .10, 2); cuffs(m)
add('suit', 'top', [top_(m, 'suit', 'sl_plain', y1=-.18)] + [tag(x, Mt('plain', tile(), TOP)) for x in lapel(m.D, .004, .125, .452, .004, .078, .062)], (1350, 660, 210))
def quilt(m, amp, sp):
    m = sub(m); a = armw(m.A); L = arm_coord(m.P)[0]; N = normals(m.P, m.F); h = lerp(m.P[:, 1] + .062, L + .02, ss(.4, .6, a)); m.P = m.P + N * (amp * (abs(sin(pi * h / sp)) ** .7 - .35))[:, None]; return m
m = shirt(.034, .05, -.085, .490, .486, 0., .030, lambda L: np.interp(L, [0, .1, .28, .46, .49], [.094, .086, .078, .068, .056]), 4, n=0); D_ = m.D; c_ = m.cuts; m = quilt(m, .011, .072); m.cuts, m.D, m.vee = c_, D_, False; m = cutto(m, 1400); L = m.loop(neckl); p = m.P[L]; c = p.mean(0); r = unit((p - c) * [1, 0, 1]); Y = np.array([0, 1., 0]); m.extrude(L, [p + r * .010 + Y * .018, p + r * .002 + Y * .036, p - r * .006 + Y * .044, p - r * .016 + Y * .034, p - r * .020 + Y * .004]); m.hem(m.loop(low), .012, .03); cuffs(m, .010, .03); m.D = D_
add('puffer', 'top', [top_(m, 'puffer', 'sl_puff')], (1850, 740, 230))
m = shirt(.026, .08, -.2, .515, .092, 0., .020, lambda L: np.interp(L, [0, .1, .28, .51], [.080, .072, .066, .062]), 4, lambda P, A: np.where((P[:, 2] > .02) & (P[:, 1] > .24), abs(P[:, 0]) - (P[:, 1] - .27) * .30, 1.), 950); tail(m, -.44, .17, 6); cuffs(m, .006)
add('coat', 'top', [top_(m, 'coat', 'sl_plain', y1=-.46)] + [tag(x, Mt('plain', tile(), TOP)) for x in lapel(m.D, .006, .255, .462, .004, .080, .078, .55)], (1450, 720, 230))
# ── 아래옷
def pants(rr, y1=-.940, off=.003, waist=-.02, up=.045, n=660):
    m = TI.take((armw(TI.A)[TI.F].mean(1) < .5) & (TI.P[TI.F].mean(1)[:, 1] < .09)).clip(lambda P, A: waist + .02 - P[:, 1]).clip(lambda P, A: P[:, 1] - y1 + .02 - up * ss(-.035, .035, P[:, 2])); N = normals(m.P, m.F); l, a, r, d = leg_coord(m.P); t = ss(.15, .26, l); Q = m.P + N * off; m.P = lerp(Q, m.P + d * (np.maximum(rr(l, a), r + off) - r)[:, None], t[:, None]); m.relax(3); m = legs(slim(m, n)).clip(lambda P, A: waist - P[:, 1]).clip(lambda P, A: P[:, 1] - y1 - up * ss(-.035, .035, P[:, 2])); m.legs = True; [m.hem(m.loop(ankle(S)), .004, .03, True) for S in 'LR']
    for S in 'LR': m.A[:, BI['kn' + S]] += m.A[:, BI['an' + S]]; m.A[:, BI['an' + S]] = 0                               # 바짓단은 발목을 따라 꺾이지 않는다
    return m
JR = lambda l, a: np.interp(l, [.15, .3, .48, .7, .93], [.090, .084, .070, .067, .066]) + .004 * cos(a) * ss(.85, .93, l)
leg = lambda m, reg, c: tag(m, Mt(reg, UVL, c, TIE if 0 else WHITE))
add('pants', 'low', [leg(pants(JR), 'jeans', LOW)], (820, 420, 140))
add('wide', 'low', [leg(pants(lambda l, a: np.interp(l, [.15, .3, .48, .7, .93], [.094, .092, .088, .096, .106]), -.945, .008), 'slacks', LOW)], (820, 420, 140))
add('shorts', 'low', [leg(pants(lambda l, a: np.interp(l, [.15, .3, .45], [.096, .098, .100]), -.43, .004, up=.0, n=560), 'slacks', LOW)], (760, 300, 100))
def UNDER():
    m = pants(lambda l, a: 0 * l, -.30, -.005, .0, 0., 300); m.A[:, :25] = lerp(skirtw(m.P)[:, :25], m.A[:, :25], ss(-.14, -.27, m.P[:, 1])[:, None]); return tag(m, Mt('plain', tile(), DARK))
HD = drape(.017, .55, .06); hipr = lambda a, y: HD.rad(a, np.maximum(y, -.075))
def skirt(y1, flare, rows, wave, na=40, off=.004):
    """허리에서 퍼지는 치마"""
    def f(u, v):
        a = u * 2 * pi; y = lerp(.052, y1, v); d = np.maximum(-.05 - y, 0); r = np.maximum(hipr(a, y), hipr(a, np.maximum(y, -.075)) ) + off + flare(d) + wave(a, d); fr = DFEM(a, np.maximum(y, -.07), .005); r = np.maximum(r, np.hypot(fr[..., 0], fr[..., 2] - TCz(np.maximum(y, -.07))) * ss(-.30, -.10, y)); return np.stack([sin(a) * r, y + 0 * a, TCz(np.maximum(y, -.15)) + cos(a) * r * (1 - .10 * ss(0, .3, d))], -1)
    m = shell(f, np.linspace(0, 1, na + 1)[:-1], np.linspace(0, 1, rows), lambda P: skirtw(P)); outward(m); m.hem(m.loop(lambda c: c[1] < -.1), .004, .03); m.hem(m.loop(lambda c: c[1] > 0), .010, .03); return m
sk = lambda m, reg, y1: tag(m, Mt(reg, UVS(y1), LOW, WHITE))
add('skirt', 'low', [sk(skirt(-.45, lambda d: .04 * d + .15 * np.maximum(d - .09, 0), 8, lambda a, d: .010 * ss(.05, .4, d) * sin(a * 5 + 1)), 'skirt', -.45), UNDER()], (1000, 380, 130))
add('pleat', 'low', [sk(skirt(-.37, lambda d: .04 * d + .38 * np.maximum(d - .09, 0), 7, lambda a, d: .014 * ss(.07, .25, d) * (np.mod(a / (2 * pi) * 24, 1) - .5), 72), 'pleat', -.37), UNDER()], (1200, 420, 130))
add('gown', 'low', [sk(skirt(-.80, lambda d: .15 * d ** .9, 13, lambda a, d: .024 * ss(.05, .7, d) * sin(a * 6 + 1 + 1.5 * d)), 'gown', -.80), UNDER()], (1250, 480, 150)); PARTS['gown'][1][0].keep = lambda P: .9 * np.exp(-((P[:, 1] + .57) / .05) ** 2)     # 무릎 높이의 점을 남겨야 뛸 때 매끈하게 굽는다
# ── 살: 팔, 손, 다리
B0 = BO.take(slice(None)); al = arm_coord(B0.P); isarm = armw(B0.A)
FLAT = lambda c, b=DARK: Mt('body', lambda P: tile(4.)(P), c, b)
ar = B0.take(isarm[B0.F].mean(1) > .5); L_, _, r_, d_ = arm_coord(ar.P); ar.P = ar.P - d_ * (np.minimum(r_ * .25, .012) * ss(.205, .15, L_))[:, None]      # 소매 속은 조금 가늘게
add('arm', 'skin', [tag(ar.clip(lambda P, A: arm_coord(P)[0] - .122).clip(lambda P, A: .470 - arm_coord(P)[0]), FLAT(SKIN))], (420, 170, 44))
UVH = lambda P: (lambda c: (abs(c[1]) / pi, (c[0] - .46) / .24))(arm_coord(P))
add('hand', 'skin', [tag(ar.clip(lambda P, A: arm_coord(P)[0] - .465), Mt('hand', UVH, GLOVE, SKIN))], (400, 150, 28))
lg = B0.take((isarm[B0.F].mean(1) < .5) & (B0.P[B0.F].mean(1)[:, 1] < -.08)); [add(n, 'skin', [tag(legs(lg.clip(lambda P, A: y - P[:, 1]).clip(lambda P, A: P[:, 1] + .915)), FLAT(SKIN))], q) for n, y, q in (('leg', -.26, (520, 180, 44)), ('calf', -.385, (420, 150, 36)))]
# ── 신발
def footbox():
    V = bm.X[:13380]; q = V[(V[:, 0] > 0) & (V[:, 1] < -.93)]; c = q.mean(0); w, e = np.linalg.eigh(np.cov((q[:, [0, 2]] - c[[0, 2]]).T)); d = e[:, 1] * np.sign(e[1, 1]); y = np.arctan2(d[0], d[1]); R = np.array([[cos(y), 0, sin(y)], [0, 1, 0], [-sin(y), 0, cos(y)]]); X = (q - [c[0], -.98, c[2]]) @ R; return R, np.array([c[0], -.98, c[2]]), X
FR, FO, FX = footbox(); Z0, Z1 = FX[:, 2].min() - .012, FX[:, 2].max() + .016; zs = np.linspace(Z0, Z1, 40)
def prof(z, k):
    q = FX[abs(FX[:, 2] - z) < .014]; return (q[:, 0].min(), q[:, 0].max())[k] if len(q) else np.nan
fix = lambda a: blur(np.interp(zs, zs[~np.isnan(a)], a[~np.isnan(a)])[:, None], 0, 2)[:, 0]; XL, XR = (fix(np.array([prof(z, k) for z in zs])) for k in (0, 1))
def shoe(top, sole=.024, toe=2.4, wide=.007, heel=0., nz=17, nk=14, pinch=0.):
    """발 모양 틀에 씌운 신발. top(t): 발등 높이"""
    t = np.r_[0, .008, .035, .10, np.linspace(.18, .86, nz - 8), .92, .965, .99, 1]
    e = lambda t: np.minimum((1 - (1 - clamp(t / .10)) ** 3.2) ** (1 / 3.2), (1 - (1 - clamp((1 - t) / .24)) ** toe) ** (1 / toe))
    def f(u, v):
        z = lerp(Z0, Z1, v); a, b = np.interp(z, zs, XL) - wide, np.interp(z, zs, XR) + wide; k = np.maximum(e(v), .02); mid, h = (a + b) / 2, (b - a) / 2 * k * (1 - pinch * ss(.6, 1, v)); th = u * 2 * pi; c, s = cos(th), sin(th); H = lerp(sole, top(v), np.where(v > .5, k ** .45, k ** .25)); up = s > 0
        x = np.sign(c) * abs(c) ** np.where(up, .85, .35); y = np.where(up, sole + abs(s) ** .75 * (H - sole), sole * (1 - abs(s) ** .35)); bulge = np.where(up, 1 - .16 * abs(s), 1.05); lift = .008 * ss(.80, 1, v) ** 2 + heel * ss(.62, .30, v) * np.where(up, 1, .0)
        return np.stack([mid + x * h * bulge, y + lift, z], -1) @ FR.T + FO
    us = (np.r_[np.linspace(0, .5, nk - 5), .54, .62, .75, .88, .96]); m = shell(f, us, t, {'anL': 1}); return outward(m, FO + [0, .05, 0])
def pair(m):
    q = Sh(m.P * [-1, 1, 1], m.F[:, ::-1], m.A.copy()); q.A[:, :25] = m.A[:, [BI[n[:-1] + {'L': 'R', 'R': 'L'}[n[-1]]] if n[-1] in 'LR' else i for i, n in enumerate(BN)]]; q.A[:, [25, 28]] *= -1; return join(m, q)
def fluv(P):                                                                                                       # 신발 그림: 옆에서 본 모양
    s = np.sign(P[:, 0]); X = (P * np.c_[s, s * 0 + 1, s * 0 + 1] - FO) @ FR; return (X[:, 2] - Z0) / (Z1 - Z0), 1 - X[:, 1] / .13
sneaker = pair(shoe(lambda t: np.interp(t, [0, .06, .30, .48, .75, 1], [.080, .083, .080, .071, .056, .044])))
add('shoe', 'foot', [tag(sneaker, Mt('shoe', fluv, SHOE, WHITE))], (380, 170, 40))
bt = pair(shoe(lambda t: np.interp(t, [0, .06, .32, .50, .75, 1], [.080, .083, .078, .070, .062, .054]), .030, 2.8, .009)); sh = TI.take((TI.P[TI.F].mean(1)[:, 1] < -.6)).clip(lambda P, A: -.80 - P[:, 1]).clip(lambda P, A: P[:, 1] + .905); l, a, r, d = leg_coord(sh.P); sh.P = sh.P + d * (np.clip(r + .004, .046, .050) - r)[:, None]; [sh.hem(sh.loop(lambda c, q=q: c[0] * q > 0 and c[1] > -.86), .006, .02) for q in (1, -1)]
add('boot', 'foot', [tag(bt, Mt('boot', fluv, SHOE)), tag(sh, Mt('plain', tile(), SHOE))], (640, 240, 44))
hl = pair(shoe(lambda t: np.interp(t, [0, .06, .30, .50, .62, 1], [.066, .070, .088, .078, .056, .034]), .012, 1.7, .001, .0, pinch=.18)); blk = shell(lambda u, v: np.stack([.019 * cos(u * 2 * pi) * (1 - .3 * v), .034 * (1 - v) - .0, Z0 + .030 + .021 * sin(u * 2 * pi) * (1 - .3 * v)], -1) @ FR.T + FO, np.arange(6) / 6, np.array([0, 1.]), {'anL': 1}); outward(blk)
add('heel', 'foot', [tag(hl, Mt('heel', fluv, SHOE, SKIN))], (440, 160, 36))

# ───────────────────────── 머리 ─────────────────────────
say('머리'); keep = (B0.P[:, 1] > .425 + .30 * np.maximum(np.hypot(B0.P[:, 0], B0.P[:, 2]) - .075, 0) - .035 * ss(.02, .08, B0.P[:, 2])) & (abs(B0.P[:, 0]) < .125); hd = Sh(bm.X, group('body')[keep[B0.F].all(1)], np.c_[ATT, EXPR, FACE]).take(slice(None))          # 머리만 표정 이동량까지 가진다
lipw = np.zeros(len(bm.X))
for t in ('mouth/mouth-upperlip-volume-incr', 'mouth/mouth-lowerlip-volume-incr'): i, d = mh.target(t); q = np.linalg.norm(d, axis=1); lipw[i] = np.maximum(lipw[i], ss(.25, .6, q / q.max()))
TT = bvh(TI.P, TI.F); SK = bvh(hd.P, hd.F); C0 = np.array([0, .655, .022])                                                                   # 머리 껍질 지도
def skull_map(na=96, nt=64, t1=2.5):
    r = np.zeros((nt, na))
    for j in range(nt):
        for i in range(na):
            a, t = i / na * 2 * pi, j / (nt - 1) * t1; d = np.array([sin(a) * sin(t), cos(t), cos(a) * sin(t)]); h = SK.ray_cast((C0 + d * .4).tolist(), (-d).tolist(), .4); r[j, i] = .4 - h[3] if h[0] is not None else np.nan
    m = np.isnan(r); r[m] = np.nanmedian(r); return r
_sm = blur(skull_map(), 2.2, 1.6)
def skull(a, t, o=0.):
    """머리 겉면의 점. a 0=앞 π/2=왼쪽, t 0=정수리 → 아래로"""
    a, t, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float), np.asarray(o, float)); A = np.mod(a / (2 * pi), 1) * 96; T = clamp(t / 2.5) * 63; i = np.floor(A).astype(int) % 96; j = np.minimum(np.floor(T).astype(int), 62); fa, ft = A - np.floor(A), T - j; k = (i + 1) % 96; R = _sm
    r = (R[j, i] * (1 - fa) + R[j, k] * fa) * (1 - ft) + (R[j + 1, i] * (1 - fa) + R[j + 1, k] * fa) * ft; r = np.minimum(r, np.interp(abs(np.mod(a + pi, 2 * pi) - pi), [0, 1.1, 1.35, 2.0, pi], [.2, .102, .098, .115, .2])); return C0 + np.stack([sin(a) * sin(t), cos(t), cos(a) * sin(t)], -1) * (r + o)[..., None]
HLA, HLY = [0, .35, .62, .95, 1.15, 1.40, 1.62, 1.85, 2.3, pi], [.708, .710, .708, .690, .655, .640, .655, .620, .585, .572]
hairy = lambda a: np.interp(abs(np.mod(a + pi, 2 * pi) - pi), HLA, HLY)                                             # 머리선 높이
def t_at(a, y):
    """높이 y 가 되는 t"""
    T = np.linspace(.3, 2.4, 90); a = np.asarray(a, float); Y = skull(a[..., None], T)[..., 1]; return T[np.argmin(abs(Y - np.asarray(y)[..., None]), -1)]
HB = {'head': 1}; NH = Near(hd.P, hd.F); HA = hd.A
def onhead(P, F, W=None):
    """머리에 붙는 것: 여자/노인 이동량은 두피에서 옮겨 온다. 놀람에는 움직이지 않는다"""
    A = NH(P, HA)[0]; A[:, 31:34] = 0; A[:, 28:31] *= .3; q = np.asarray(P)[:, 1]
    if W is None: A[:, :25] = 0; A[:, 4] = 1
    else: A[:, :25] = W(np.asarray(P))
    return Sh(P, F, A)
def cap(fn, us, vs, mt, W=None, close=True, th=0., c=None):
    u, v = np.meshgrid(us, vs); P = fn(u, v); F = grid(*u.shape, False, close); m = onhead(P.reshape(-1, 3), F, W); outward(m, c)
    if th: [m.hem(L, th, .012) for L in m.loops()]
    return tag(m, mt)
RING = lambda n: np.arange(n) / n; HM = Mt('hair', None, HAIR, DARK)
def hairs(na, rows, off, end=None, fall=None, clump=(11, .004), front=None, W=None, seed=0):
    """머리카락 껍질: 정수리에서 머리선까지 두피를 따라가고, fall 이 있으면 거기서부터 늘어진다.
    off(a, v) 두께, end(a) 끝나는 높이, fall(a) 늘어지는 길이"""
    a = np.arange(na) / na * 2 * pi; rg = np.random.default_rng(seed + 5); ye = (hairy(a) if end is None else end(a)) + rg.uniform(-.003, .003, na) * (side_(a) < .9); te = t_at(a, ye); fl = np.zeros(na) if fall is None else fall(a); vs = np.linspace(0, 1, rows); n2 = 0 if fall is None else 7; P = []
    jag = rg.uniform(.75, 1.1, na); cl = clump[1] * (abs(sin(a * clump[0] / 2 + seed)) * 1.4 - .7 + rg.uniform(-.35, .35, na))
    for v in vs: o = off(a, v) + cl * ss(.12, .5, v) * (1 - .9 * ss(.86, 1, v) * (fl <= 0)); P.append(skull(a + .10 * sin(v * 3 + a * 2) * v, te * np.maximum(v, .02), np.maximum(o * (1 - .85 * ss(.78, 1, v) * (fl <= 0)), .0012)))
    for k in range(1, n2 + 1):
        s = k / n2; q = P[rows - 1].copy(); r = unit((q - C0) * [1, 0, 1]); L = fl * s * lerp(1, jag, s); q[:, 1] -= L; q += r * (.010 * sin(s * pi) * (fl > 0) - .030 * s ** 2 * ss(.02, .10, fl) + cl * s * .8 * (fl > 0))[:, None]
        q[:, 0] *= 1 - .22 * ss(.56, .40, q[:, 1]); lowq = (q[:, 1] < .53) & (q[:, 2] < .06)                                    # 어깨 아래는 등을 타고 흐른다
        for i in np.where(lowq)[0]: h = TT.ray_cast([q[i, 0], q[i, 1], -.6], [0, 0, 1.], 1.)[0]; q[i, 2] = min(q[i, 2], h[2] - .020 - .010 * s) if h else q[i, 2]
        P.append(q)
    P = np.array(P); m = onhead(P.reshape(-1, 3), grid(len(P), na, False, True), W); outward(m, C0); v = np.repeat(np.arange(len(P)) / (rows - 1), na); al = np.tile(a, len(P)); m.uvh = np.c_[al, v]; m.hem(m.loop(lambda c: True), .004, .012); return tag(m, HM)
def headed(p, mt): m = part(p, {'head': 1}); m.A = onhead(m.P, m.F).A; return tag(m, mt)
side_ = lambda a: abs(np.mod(a + pi, 2 * pi) - pi)                                                                     # 앞에서 잰 각 0~π
tri01 = lambda x: 1 - abs(np.mod(x, 2) - 1)
HM.uv = lambda P: (tri01(np.arctan2(P[:, 0], P[:, 2] - C0[2]) * 2.2 + 8), clamp(np.arccos(clamp((P[:, 1] - C0[1]) / np.maximum(np.linalg.norm(P - C0, axis=1), 1e-6), -1, 1)) / 3.0))
HMT = Mt('hair', lambda P: (tri01(P[:, 0] * 30 + 9), tri01(P[:, 1] * 5 + 9)), HAIR, DARK)
longw = lambda P: (lambda k: np.stack([0 * k, 0 * k, (1 - k) * .75, (1 - k) * .25, k] + [0 * k] * 20, -1))(ss(.42, .56, P[:, 1]))
def lock(path, r, n=9, k=7, W=None, sq=1., braid=0.):
    """뒤로 묶은 머리채"""
    def f(u, v):
        c = spline(path, v); e = 1e-2; d = unit(spline(path, clamp(v + e)) - spline(path, clamp(v - e))); s = unit(np.cross(d, [0, 0, 1.]) + 1e-9); t = np.cross(d, s); R = r * (sin(pi * clamp(v * .92 + .06)) ** .6) * (1 + braid * abs(sin(v * pi * 7))) + .001; a = u * 2 * pi; return c + s * (cos(a) * R)[..., None] + t * (sin(a) * R * sq)[..., None]
    return tag(outward(onhead(*(lambda u, v: (f(u, v).reshape(-1, 3), grid(*u.shape, False, True)))(*np.meshgrid(RING(k), np.linspace(0, 1, n))), W)), HMT)
def ball(c, r, na=12, nt=8, mt=HMT, wob=0.):
    f = lambda u, v: np.array(c) + np.stack([sin(u * 2 * pi) * sin(v * pi), cos(v * pi), cos(u * 2 * pi) * sin(v * pi)], -1) * (np.array(r) * (1 + wob * sin(u * 25 + v * 13)[..., None])); return cap(f, RING(na), np.linspace(.02, .98, nt), mt, c=np.array(c))
n_ = (600, 240, 42); say('머리카락')
add('short', 'hair', [hairs(36, 9, lambda a, v: .006 + .014 * ss(1, .2, v) * (1 - .5 * ss(.9, 2., side_(a))) + .006 * ss(.75, 0, side_(a)) * ss(.5, .9, v), clump=(13, .005))], n_)
add('side', 'hair', [hairs(36, 9, lambda a, v: (.005 + .021 * ss(1.05, .15, v)) * (1 - .55 * ss(1.0, 1.7, side_(a))) + .010 * ss(1.0, .3, abs(a - .5)) * ss(.45, .9, v), clump=(9, .004), seed=2)], n_)
add('buzz', 'hair', [hairs(30, 8, lambda a, v: .0035 + .002 * (1 - v), clump=(1, .0))], (420, 160, 40))
add('spike', 'hair', [hairs(44, 9, lambda a, v: .007 + (.020 + .016 * abs(sin(a * 5.5 + v * 4))) * ss(1.0, .25, v) * (1 - .7 * ss(.9, 1.6, side_(a))), clump=(22, .008), seed=3)], (680, 250, 66))
add('curl', 'hair', [hairs(40, 10, lambda a, v: .016 + .022 * ss(1.1, .3, v) + .007 * sin(a * 9 + sin(v * 14) * 2) * sin(v * 15 + a * 3), clump=(17, .004), seed=4)], (700, 260, 66))
bangs = lambda a: .034 * ss(.85, .55, side_(a))
add('bob', 'hair', [hairs(40, 9, lambda a, v: .008 + .009 * ss(.0, .7, v), lambda a: np.where(side_(a) < .8, .712, .672), lambda a: np.where(side_(a) < .8, .036, np.interp(side_(a), [.8, 1.0, 1.3, pi], [.09, .150, .155, .150])), (10, .001), W=longw, seed=5)], (700, 270, 46))
add('long', 'hair', [hairs(40, 9, lambda a, v: .007 + .008 * ss(0, .7, v), lambda a: np.where(side_(a) < .62, .712, .676), lambda a: np.interp(side_(a), [0, .5, .62, .95, 1.25, 1.75, 2.0, pi], [.012, .014, .05, .15, .175, .19, .34, .38]), (9, .001), W=longw, seed=6)], (740, 280, 48))
back_ = lambda: hairs(34, 8, lambda a, v: .006 + .006 * ss(1, .4, v), clump=(15, .002), seed=7)
add('pony', 'hair', [back_(), lock([[0, .715, -.075], [0, .735, -.112], [0, .700, -.142], [0, .60, -.140], [.004, .50, -.128], [0, .42, -.130]], .026, 11, 8, longw, .8)], (680, 260, 46))
add('bun', 'hair', [back_(), ball([0, .742, -.082], [.040, .036, .036], wob=.05)], (640, 240, 44))
add('braid', 'hair', [back_(), lock([[0, .66, -.090], [0, .62, -.112], [0, .55, -.112], [.01, .46, -.122], [.012, .36, -.138], [.010, .27, -.140]], .020, 22, 7, longw, .8, .5)], (760, 270, 48))

# ── 눈: 앞쪽만 있는 공. 여자와 노인 이동량은 눈 자리의 평균
EYE = {}
for S, g in (('L', 'helper-l-eye'), ('R', 'helper-r-eye')): i = np.unique(group(g)); EYE[S] = (bm.X[i].mean(0), np.linalg.norm(bm.X[i] - bm.X[i].mean(0), axis=1).max(), np.c_[ATT, EXPR][i].mean(0))
def eye_(S):
    c, r, A = EYE[S]; u, v = np.meshgrid(RING(14), np.array([0.02, .16, .27, .38, .47, .62, .85, 1.15, 1.45])); yaw = .06 * (1 if S == 'L' else -1); q = np.stack([sin(v) * sin(u * 2 * pi), sin(v) * cos(u * 2 * pi), cos(v)], -1).reshape(-1, 3); P = c + q @ rot(y=yaw).T * r * .985; A = np.c_[np.tile(A, (len(P), 1)), np.zeros((len(P), NA - 37))]; A[:, 31:37] = 0; A[:, 43:46], A[:, 46:49] = np.cross((0, 1, 0), P - c) * .38, np.cross((-1, 0, 0), P - c) * .38; m = outward(Sh(P, grid(9, 14, False, True), A), c); m.M = np.zeros(len(m.F), int); m.mats = [Mt('eye', None, WHITE, IRIS, DARK)]; m.uvh = np.stack([.5 + q[:, 0] * .5, .5 - q[:, 1] * .5], -1); m.eye = (c, r, yaw); return m
def eyeuv(P):
    s = np.where(P[:, 0] > 0, 1, -1); c = np.where(s[:, None] > 0, EYE['L'][0], EYE['R'][0]); q = (P - c) / EYE['L'][1]; q = np.where(s[:, None] > 0, q @ rot(y=.06), q @ rot(y=-.06)); return .5 + q[:, 0] * .5, .5 - q[:, 1] * .5
HEADMT = Mt('head', lambda P: (hu(np.arctan2(abs(P[:, 0]), P[:, 2] - .02)), (.775 - P[:, 1]) / .395), SKIN, HAIR, LIP)
HU = ([0, .45, .9, 1.5, pi], [0, .32, .56, .76, 1.]); hu = lambda a: np.interp(a, *HU)                         # 얼굴 앞쪽에 그림을 더 많이
eyes = join(eye_('L'), eye_('R')); eyes = tag(eyes, Mt('eye', eyeuv, WHITE, IRIS, DARK))
def sky(P, N, tree, n=24, d=.18, eps=.0015):
    """점마다 하늘이 얼마나 보이는지(0~1)"""
    k = np.arange(n) + .5; ph = k * 2.39996; z = 1 - 2 * k / n; D = np.stack([np.sqrt(1 - z * z) * cos(ph), z, np.sqrt(1 - z * z) * sin(ph)], -1); out = np.zeros(len(P))
    for i, (p, m) in enumerate(zip(P, N)):
        c = D @ m; j = c > .05; o = (p + m * eps).tolist(); out[i] = sum(w for q, w in zip(D[j].tolist(), c[j]) if tree.ray_cast(o, q, d)[0] is None) / max(c[j].sum(), 1e-6)
    return out
def keepbig(m):
    """떨어진 조각(입속, 콧속) 가운데 가장 큰 것만"""
    lab = np.arange(len(m.P))
    while True:
        k = lab[m.F].min(1); n = lab.copy(); [np.minimum.at(n, m.F[:, i], k) for i in range(3)]
        if (n == lab).all(): break
        lab = n
    f = lab[m.F[:, 0]]; return f == np.bincount(f).argmax()
hd.P = hd.P - normals(hd.P, hd.F) * (.009 * ss(.090, .108, np.hypot(hd.P[:, 0], hd.P[:, 2])) * (hd.P[:, 1] < .50))[:, None]; hd = tag(hd, HEADMT); fc = hd.P[hd.F].mean(1); fnm = unit(np.cross(hd.P[hd.F[:, 1]] - hd.P[hd.F[:, 0]], hd.P[hd.F[:, 2]] - hd.P[hd.F[:, 0]])); sk_ = np.where((fc[:, 2] > .06) & (fc[:, 1] < .60), sky(fc, fnm, SK, 20), 1.); inner = sk_ < .03; shut = tag(hd.take(sk_ >= .20), HEADMT); mouth = tag(hd.take(inner), Mt('smooth', lambda P: (P[:, 0] * 0 + .5, P[:, 0] * 0 + .5), DARK)); hd = tag(hd.take(~inner), HEADMT)   # 입속은 검게
hd.keep = lambda P: .55 * ss(.04, .08, P[:, 2]) * ss(.535, .56, P[:, 1]) * ss(.70, .67, P[:, 1]) + .3 * np.exp(-((abs(P[:, 0]) - .03) / .02) ** 2 - ((P[:, 1] - .645) / .015) ** 2) * (P[:, 2] > .08); hd.sym = True
shut = tag(shut.take(keepbig(shut)), HEADMT)
for L in [L for L in shut.loops() if shut.P[L][:, 2].mean() > .06 and shut.P[L][:, 1].mean() < .61]: c = len(shut.P); b = np.roll(L, -1); shut.P = np.vstack([shut.P, shut.P[L].mean(0)]); shut.A = np.vstack([shut.A, shut.A[L].mean(0)]); shut.F = np.vstack([shut.F, np.c_[b, L, 0 * L + c]])
w_ = ss(2.2, 1.3, np.hypot(shut.P[:, 0] / .030, (shut.P[:, 1] - shut.P[-1, 1]) / .0115)) * (shut.P[:, 2] > .06)
for _ in range(14):                                                                                                    # 다문 입술의 골을 편다. 입술은 그림이 그린다
    S_, n_ = np.zeros_like(shut.P), np.zeros(len(shut.P)); [(np.add.at(S_, shut.F[:, i], shut.P[shut.F[:, j]]), np.add.at(n_, shut.F[:, i], 1)) for i in range(3) for j in range(3) if i != j]; shut.P = lerp(shut.P, S_ / np.maximum(n_, 1)[:, None], w_[:, None] * .7)
shut = tag(shut, HEADMT); shut.keep = hd.keep; shut.N, shut.NF = normals(shut.P, shut.F), normals(shut.P + shut.A[:, 25:28], shut.F); hd.shut = shut                    # 멀리서 쓰는 입 다문 얼굴
add('head', 'skin', [hd, eyes, mouth], (1700, 540, 170))
def teeth():
    """이: 인체에 딸린 보조 메시에서 씹는 쪽만 쓴다(영웅의 skin.py mouth 와 같은 재료). 표정 목표가 이 점들도 움직여서 입을 벌리면 아랫니가 턱을 따라 내려간다. 가장 가까운 머리(c_body)에만 넣는다"""
    out = []
    for g, up, dv in (('helper-upper-teeth', 1, (0, -.0022, .0008)), ('helper-lower-teeth', -1, (0, .0006, -.0004))):
        Fg = group(g); vs, inv = np.unique(Fg, return_inverse=True); P = bm.X[vs]; arc = np.arctan2(P[:, 0], P[:, 2] - (P[:, 2].max() - .03)) * .03; edge = np.array([(up * P[abs(arc - a) < .007, 1]).min() for a in arc]) * up; crown = up * (P[:, 1] - edge)
        Fl = inv.reshape(-1, 3); Fl = Fl[crown[Fl].mean(1) < .0105]; u, i = np.unique(Fl, return_inverse=True); A = np.c_[ATT, EXPR, FACE][vs[u]]; A[:, :25] = A[:, :25].mean(0); out.append(Sh(P[u] + dv, i.reshape(-1, 3), A))
    m = join(*out); m.N = normals(m.P, m.F); m.NF = normals(m.P + m.A[:, 25:28], m.F); m.dim = .34; say('이', len(m.F), '입 벌릴 때 아랫니 이동', round(float(abs(out[1].A[:, 37 + 3 * FN.index('open') + 1]).max()), 4)); return tag(m, Mt('tooth', lambda P: (P[:, 0] * 0 + .5, P[:, 0] * 0 + .5), WHITE))   # 어두운 흰색 칸(tooth)과 그늘 값(dim)을 함께 쓴다: 밝으면 이만 떠 보인다
TEETH = teeth()

# ───────────────────────── 모자 ─────────────────────────
say('모자와 소품'); CL = lambda c=HAT, reg='plain', k=6.: Mt(reg, tile(k), c); V01 = lambda n: np.linspace(0, 1, n)
def dome(yb, off, nr=7, na=26, mt=None, W=None): return cap(lambda u, v: skull(u * 2 * pi, t_at(u * 2 * pi, yb(u * 2 * pi)) * np.maximum(v, .02), off(u * 2 * pi, v)), RING(na), V01(nr), mt or CL(), W, th=.003, c=C0)
def brim(a0, a1, y0, w, drop, mt=None, na=13, off=.018, th=.004, close=False, tilt=0.):
    def f(u, v):
        a = lerp(a0, a1, u); k = 1 if close else (sin(pi * clamp(u * .94 + .03)) ** .55); p = skull(a, t_at(a[0], y0(a[0]))[None].repeat(len(a), 0), off); r = unit((p - C0) * [1, 0, 1]); return p + r * (w(a) * k * v)[..., None] + np.array([0, 1., 0]) * (-drop(a) * v ** 1.4 * k)[..., None]
    us = RING(na) if close else V01(na); u, v = np.meshgrid(us, V01(4)); P = f(u, v); F = grid(4, na, False, close); up = onhead(P.reshape(-1, 3), F); g = np.cross(up.P[F[:, 1]] - up.P[F[:, 0]], up.P[F[:, 2]] - up.P[F[:, 0]])
    if g[:, 1].sum() < 0: up.F = up.F[:, ::-1]
    dn = Sh(up.P - [0, th, 0], up.F[:, ::-1], up.A.copy()); m = join(up, dn); n = 4 * na; e = 3 * na + np.arange(na); w_ = []
    for i in range(na if close else na - 1): a, b = e[i], 3 * na + (i + 1) % na; w_ += [(a, b, b + n), (a, b + n, a + n), (b, a, b + n), (b + n, a, a + n)]
    m.F = np.concatenate([m.F, np.array(w_)]); return tag(m, mt or CL())
h_ = (520, 200, 36); bk = lambda f, b: lambda a: lerp(f, b, ss(.6, 2.4, side_(a)))
add('cap', 'worn', [dome(bk(.706, .655), lambda a, v: .024 + .003 * ss(1, .3, v)), brim(-.95, .95, lambda a: .707 + 0 * a, lambda a: .072 + 0 * a, lambda a: .016 + .030 * ss(.1, 1, abs(a))), ball([0, .7745, .030], [.006, .004, .006], 6, 4, CL())], h_)
add('beanie', 'worn', [dome(bk(.716, .660), lambda a, v: .021 + .008 * ss(.85, 0, v), mt=CL(reg='rib', k=9.)), cap(lambda u, v: skull(u * 2 * pi, t_at(u * 2 * pi, bk(.700, .640)(u * 2 * pi)) - .30 * (1 - v), .026 + .003 * sin(v * pi)), RING(26), V01(4), CL(reg='rib', k=9.), th=.006, c=C0)], h_)
add('sun', 'worn', [dome(bk(.706, .672), lambda a, v: .025 + .007 * ss(1, .4, v), mt=CL(reg='straw', k=8.)), brim(0, 2 * pi, bk(.708, .675), lambda a: .095 + .006 * sin(a * 3), lambda a: .020 + .012 * cos(a * 2), CL(reg='straw', k=8.), 28, .019, close=True), cap(lambda u, v: skull(u * 2 * pi, t_at(u * 2 * pi, bk(.708, .675)(u * 2 * pi)) - .20 * (1 - v), .024), RING(26), V01(2), CL(DARK), th=.003, c=C0)], h_)
SM = lambda c=HAT: Mt('smooth', tile(4.), c)
add('hard', 'worn', [dome(bk(.706, .668), lambda a, v: .029 + .006 * ss(1, .2, v) + .006 * np.exp(-(np.minimum(side_(a), pi - side_(a)) / .16) ** 2) * ss(.95, .6, v), 8, 32, SM()), brim(0, 2 * pi, bk(.708, .670), lambda a: .014 + .034 * ss(1.1, .2, side_(a)), lambda a: .006 + 0 * a, SM(), 28, .026, close=True)], h_)
add('chef', 'worn', [cap(lambda u, v: (lambda a: np.stack([sin(a), 0 * a, cos(a)], -1) * np.interp(v, [0, .4, .5, .62, .8, .93, 1], [.098, .100, .118, .128, .118, .075, .01])[..., None] * [.92, 1, 1.08] * (1 + .05 * sin(a * 13) * ss(.4, .6, v))[..., None] + np.stack([0 * a, np.interp(v, [0, .4, .5, .62, .8, .93, 1], [.700, .765, .785, .825, .862, .878, .872]), .030 + 0 * a], -1))(u * 2 * pi), RING(39), np.array([0, .2, .4, .5, .62, .72, .8, .87, .93, .97, 1]), CL(), c=C0)], (640, 220, 40))
add('beret', 'worn', [cap(lambda u, v: skull(u * 2 * pi, t_at(u * 2 * pi, bk(.712, .672)(u * 2 * pi)) * np.maximum(v, .02), .020 + (.024 + .022 * sin(u * 2 * pi)) * sin(pi * clamp(v * .97)) ** .7), RING(28), V01(9), CL(), th=.004, c=C0), ball([0, .806, .022], [.004, .010, .004], 5, 4, CL())], h_)
add('helmet', 'worn', [dome(lambda a: lerp(.700, .640, ss(.7, 1.4, side_(a))), lambda a, v: .030 + .010 * ss(1, .3, v) - .006 * (abs(sin(a * 3)) ** 4) * ss(.2, .5, v) * ss(1, .8, v), 9, 36, SM()), brim(-.9, .9, lambda a: .704 + 0 * a, lambda a: .022 + 0 * a, lambda a: .010 + 0 * a, Mt('smooth', tile(4.), DARK), 11, .031)], h_)
add('fedora', 'worn', [cap(lambda u, v: skull(u * 2 * pi, t_at(u * 2 * pi, bk(.708, .678)(u * 2 * pi)) * np.maximum(v, .02), .023 + .029 * ss(1, .45, v)) - np.array([0, 1., 0]) * (.028 * np.exp(-(v / .28) ** 2) * (.4 + .6 * abs(cos(u * 2 * pi))) )[..., None], RING(28), V01(9), CL(), c=C0), brim(0, 2 * pi, bk(.710, .680), lambda a: .056 + 0 * a, lambda a: .012 * cos(a) - .010 * abs(sin(a)), CL(), 28, .018, close=True), cap(lambda u, v: skull(u * 2 * pi, t_at(u * 2 * pi, bk(.710, .680)(u * 2 * pi)) - .22 * (1 - v), .0225), RING(26), V01(2), CL(DARK), th=.003, c=C0)], h_)
add('nurse', 'worn', [headed(panel('n', lambda a, y, o: skull(a, t_at(np.asarray(a), np.minimum(np.asarray(y), .748)), o) + np.array([0, 1., -.25]) * np.maximum(np.asarray(y) - .748, 0)[..., None], -1.15, 1.15, .722, lambda u: .748 + .034 * sin(pi * u) ** .7, .012, .005, .003, 12, 5), CL())], (300, 120, 40))
def headscarf(u, v):
    a = u * 2 * pi; s = side_(a); y = lerp(.716, .470, ss(.45, 1.15, s)); t = np.minimum(t_at(a, np.maximum(y, .56)), 2.0) * np.maximum(clamp(v / .72), .02); p = skull(a, t, .016 + .004 * sin(a * 5 + v * 9)); k = clamp((v - .72) / .28); d = np.maximum(p[..., 1] - y, 0) * k; p = p - np.array([0, 1., 0]) * d[..., None]; return p - unit((p - C0) * [1, 0, 1]) * (.022 * k * ss(.5, 1.2, s))[..., None]
add('scarfHead', 'worn', [cap(headscarf, RING(34), V01(11), CL(), longw, th=.004, c=C0), ball([0, .505, .098], [.018, .014, .012], 8, 5, CL())], (620, 230, 44))

# ───────────────────────── 몸에 붙는 소품 ─────────────────────────
def proj(p, d, off=0.):
    """바깥의 점 p 에서 d 방향으로 몸에 닿는 곳. off 만큼 띄운다"""
    d = unit(np.array(d, float)); out = []
    for q in np.atleast_2d(p): h = TT.ray_cast(q.tolist(), d.tolist(), 1.)[0]; out.append(q if h is None else np.array(h) - d * off)
    return np.array(out)
def strip(path, up, w, h, mt, W=None, closed=False): return tag(part(sweep('s', path, rbar(w, h, .35, 1), 'x', None, '', up=up, closed=closed), W), mt)
def patch(a0, a1, y0, y1, off, mt, D=T0b, nu=4, nv=4, W=None, th=.004):
    """몸통 곡면에 붙는 네모 조각"""
    q = lambda f, x: f(x) if callable(f) else np.full_like(x, f, float); p = panel('p', lambda a, y, o: D(a, y, o), a0, a1, y0, y1, off, th, .003, nu, nv); return tag(part(p, W), mt)
m = shirt(.005, .3, -.05, .1, .484, 0., .003); m = m.clip(lambda P, A: .45 - armw(A)); add('vshirt', 'top2', [tag(m.clip(lambda P, A: np.minimum(P[:, 1] - .05, np.where(P[:, 2] > .02, .046 + .25 * np.maximum(P[:, 1] - .12, 0) - abs(P[:, 0]), np.minimum(P[:, 1] - .430, .150 - abs(P[:, 0]))))), Mt('shirt', UVT(), SHIRT, DARK)), tag(collar_(m, .032, .016), Mt('plain', tile(), SHIRT))], (420, 160, 40))
w_ = lambda u: 1 - abs(2 * u - 1)
add('tie', 'worn', [tag(outward(shell(lambda u, v: (lambda y, w: T0b(np.arcsin(clamp(((u - .5) * 2 * w) / T0b.rad(0 * y, y), -.9, .9)), y, .013 + .005 * w_(u)))(lerp(.462, .095, v), np.interp(v, [0, .08, .1, .85, .93, 1], [.014, .012, .012, .026, .024, .002])), V01(5), V01(9), close=False), [0, .3, 0]), CL(TIE))], (90, 40, 16))
def around(r0, y0, h, n=30, wob=.004, th=.024):
    def f(u, v):
        a, c = u * 2 * pi, v * 2 * pi; q = np.interp(cos(a), [-1, 0, 1], [r0 * .96, r0, r0 * 1.06]); x = q + th * cos(c) * (1 + .18 * sin(a * 4 + c)) + wob * sin(a * 7 + c * 2); return np.stack([sin(a) * x, y0 + h * sin(c) - .020 * cos(a) + .006 * sin(a * 3), cos(a) * x + .006], -1)
    u, v = np.meshgrid(RING(n), RING(8)); P = f(u, v); i = np.arange(8 * n).reshape(8, n); a, b, c, d = i, np.roll(i, -1, 1), np.roll(np.roll(i, -1, 0), -1, 1), np.roll(i, -1, 0); F = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)]); m = attach(P.reshape(-1, 3), F); k = ss(.44, .52, m.P[:, 1]); m.A[:, :25] = 0; m.A[:, 2] = 1 - .7 * k; m.A[:, 3] = .7 * k; g = np.cross(m.P[F[:, 1]] - m.P[F[:, 0]], m.P[F[:, 2]] - m.P[F[:, 0]]); o = m.P[F].mean(1); q = np.stack([o[:, 0], 0 * o[:, 0], o[:, 2]], -1); q = unit(q) * r0 + [0, y0, 0]; m.F = m.F if np.sum(g * (o - q)) > 0 else m.F[:, ::-1]; return m
add('scarf', 'worn', [tag(around(.082, .478, .036), CL(TIE, 'rib', 9.)), patch(.16, .52, .13, .46, .046, CL(TIE, 'rib', 9.), nu=4, nv=8, th=.012)], (460, 190, 60))
def apr(u, v):
    y = lerp(.31, -.42, v); ha = np.interp(y, [-.42, -.02, .04, .10, .31], [1.15, 1.30, 1.25, .62, .50]); a = (u - .5) * 2 * ha; d = np.maximum(-.05 - y, 0); r = np.maximum(HD.rad(a, np.clip(y, -.075, .46)), T0b.rad(a, np.maximum(y, -.10))) + .016 + .20 * d; return np.stack([sin(a) * r, y + 0 * a, TCz(np.maximum(y, -.15)) + cos(a) * r], -1)
m = shell(apr, V01(13), V01(15), lambda P: np.where((P[:, 1] < .05)[:, None], skirtw(P), attach(P, np.zeros((0, 3), int)).A), False); g = np.cross(m.P[m.F[:, 1]] - m.P[m.F[:, 0]], m.P[m.F[:, 2]] - m.P[m.F[:, 0]]); m.F = m.F if g[:, 2].sum() > 0 else m.F[:, ::-1]; back = Sh(m.P - normals(m.P, m.F) * .003, m.F[:, ::-1], m.A); APR = Mt('apron', lambda P: (abs(theta(P)) / 1.4, (.32 - P[:, 1]) / .75), ITEM, WHITE)
def neckstrap(x, y, off): z = np.linspace(-.035, .055, 9); bk_ = proj(np.c_[np.full(3, x), [.32, .37, .42], np.full(3, -.5)], [0, 0, 1], off * .7); p = proj(np.c_[0 * z + x * (1 + .3 * ss(-.03, .06, z)), 0 * z + .7, z], [0, -1, 0], off); f = proj(np.c_[np.linspace(x * 1.3, x * 1.35, 5), np.linspace(p[-1][1] - .015, y, 5), np.full(5, .4)], [0, 0, -1], off); q = np.concatenate([bk_, p, f]); u = np.array([TT.find_nearest(x.tolist())[1] for x in q]); t = V01(15); i = np.linspace(0, 1, len(q)); return spline(q, t), unit(np.stack([blur(np.interp(t, i, u[:, k])[:, None], 0, 1)[:, 0] for k in range(3)], -1))
add('apron', 'worn', [tag(m, APR), tag(back, CL(ITEM))] + [strip(*neckstrap(s * .072, .30, .022), .016, .003, CL(ITEM)) for s in (1, -1)] + [tag(outward(shell(lambda u, v: T0b(u * 2 * pi, .035 + .016 * (v - .5), .024), RING(26), V01(2), trunk), np.array([0, .035, 0])), CL(ITEM))], (460, 190, 60))
m = shirt(.040, .05, -.078, .1, .118, .03, .034); m = m.clip(lambda P, A: .34 - armw(A)); [m.hem(L, .005, .02) for L in m.loops()]; add('vest', 'worn', [tag(m, Mt('vest', UVT(), ITEM, WHITE))], (620, 260, 84))
def box(c, s, mt, W=None, sq=5., R=np.eye(3), na=16, nv=10):
    def f(u, v): a, b = u * 2 * pi, (v - .5) * pi; k = lambda x: np.sign(x) * abs(x) ** (2 / sq); return np.stack([k(sin(a)) * k(cos(b)) * s[0], k(sin(b)) * s[1], k(cos(a)) * k(cos(b)) * s[2]], -1) @ R.T + c
    m = shell(f, RING(na), np.array([.004, .06, .14, .26, .42, .58, .74, .86, .94, .996]) if nv == 10 else V01(nv) * .99 + .005, W); return tag(outward(m, np.array(c)), mt)
BPW = {'chest': 1}
def bagstrap(s, off, D, tops):
    """배낭 끈: 등에서 어깨를 넘어(옆에서 본 원을 따라 돌며 그 옷의 겉면까지 거리를 잰다. 깃은 넘지 않게 몸에서 off 까지만) 가슴을 지나 옆구리로"""
    a = np.array([.60, .64, .78, 1.15, 1.65, 2.15, 2.55]); y = np.array([.300, .245, .18, .125, .095, .085, .085]); f = np.stack([D(np.array([k * s]), np.array([v]), .003)[0] for k, v in zip(a, y)])
    w = np.linspace(-1.75, .95, 13); x = np.interp(w, [-.6, .95], [.088, abs(f[0][0]) * .97]); d = np.stack([0 * w, np.cos(w), np.sin(w)], -1); c = np.stack([s * x, 0 * w + .345, 0 * w], -1)
    def hit(m, k): B = bvh(m.P + k * (m.A[:, -6:-3] - np.outer(armw(m.A) * np.sign(m.P[:, 0]), [.012, 0, 0])), m.F); return np.array([.25 - (B.ray_cast((a + e * .25).tolist(), (-e).tolist(), .25)[3] or .25) for a, e in zip(c, d)])
    def over(k): g = np.max([hit(PARTS[n][1][0], k) for n in tops], 0); r = np.minimum(np.interp(w, w[g > .02], g[g > .02]) + .0065, hit(TI, k) + off); return c + d * blur(np.pad(r, 2, 'edge')[:, None], 0, .8)[2:-2]
    q0, q1 = over(0), over(1); q = np.concatenate([q0, f]); t = V01(26); i = np.linspace(0, 1, len(q)); n = np.concatenate([d + [s * .25, 0, 0], np.stack([np.sin(a) * s, 0 * a + .1, np.cos(a)], -1)])
    tr = lambda v, b: np.stack([blur(np.interp(t, i, v[:, k])[:, None], 0, b)[:, 0] for k in range(3)], -1); p = spline(q, t); m = strip(p, unit(tr(n, 1.)), .032, .006, CL(DARK), BPW)
    fe = tr(np.concatenate([q1 - q0, [TI.A[np.argmin(((TI.P - k) ** 2).sum(1)), -6:-3] for k in f]]), 1.); m.A[:, -6:-3] = fe[((m.P[:, None] - p[None]) ** 2).sum(-1).argmin(1)]; return m                 # 여성 체형에서도 옷 위에 붙어 있게
for nm, o_, dr, tops in (('backpack', .021, (.017, .16, .021), ('tee', 'fem', 'shirt')), ('packwide', .039, (.032, .05, .021), ('hoodie',)), ('packpuff', .078, (.049, .05, .021), ('puffer',))):                                                     # 두꺼운 옷 위에는 끈이 바깥으로
    ST = [bagstrap(s, o_, drape(*dr[:2], gap=dr[2]), tops) for s in (1, -1)]; z_ = .024 - min(o_, .054)
    add(nm, 'worn', [box([0, .215, -.172 + z_], [.128, .185, .062], Mt('pack', lambda P: (abs(P[:, 0]) / .13, (.41 - P[:, 1]) / .39), PACK, DARK), BPW), box([0, .140, -.238 + z_], [.098, .080, .026], Mt('pack', lambda P: (abs(P[:, 0]) / .13, (.41 - P[:, 1]) / .39), PACK, DARK), BPW, na=12)] + ST, (560, 220, 60))
add('camera', 'worn', [box([0, .175, .205], [.055, .036, .024], SM(DARK), BPW, 7, na=12), tag(outward(shell(lambda u, v: np.array([0, .173, .222]) + np.stack([sin(u * 2 * pi) * np.interp(v, [0, .8, .82, 1], [.026, .024, .018, .001]), cos(u * 2 * pi) * np.interp(v, [0, .8, .82, 1], [.026, .024, .018, .001]), np.interp(v, [0, .8, .82, 1], [0, .040, .040, .034])], -1), RING(12), np.array([0, .8, .82, 1]), BPW), np.array([0, .173, .2])), SM(DARK))] + [strip(*neckstrap(s * .066, .205, .030), .012, .003, CL(DARK), BPW) for s in (1, -1)], (420, 160, 40))
a = np.linspace(-1.5, 1.5, 15); band = np.stack([np.sin(a) * .098, .668 + np.cos(a) * .116, np.full(15, .022)], -1)
EARX = .094; add('phones', 'worn', [strip(band, band - [0, .665, .022], .018, .007, SM(TIE), HB)] + [tag(outward(onhead((lambda u, v: np.array([s * EARX, .640, .014]) + np.stack([s * np.interp(v, [0, .3, 1], [-.012, .016, .020]), np.cos(u * 2 * pi) * np.interp(v, [0, .3, 1], [.034, .034, .002]), np.sin(u * 2 * pi) * np.interp(v, [0, .3, 1], [.030, .030, .002])], -1))(*np.meshgrid(RING(12), np.array([0, .3, .85, 1]))).reshape(-1, 3), grid(4, 12, False, True)), np.array([s * EARX, .64, .014])), SM(TIE)) for s in (1, -1)], (330, 130, 40))
EC = EYE['L'][0]
def rims(fill):
    out = []
    for s in (1, -1):
        c = np.array([s * (EC[0] + .001), EC[1] - .003, 0]); a = np.linspace(0, 2 * pi, 14, endpoint=False); k = lambda x: np.sign(x) * abs(x) ** .75; e = np.stack([c[0] + k(cos(a)) * .0215, c[1] + k(sin(a)) * .0165, EC[2] + .030 - .010 * ss(.02, .055, s * (c[0] + k(cos(a)) * .0215))], -1)
        p = strip(e, np.tile([0, 0, 1.], (14, 1)), .0024, .0024, SM(DARK), HB, True); p.A = onhead(p.P, p.F).A; out.append(p)
        if fill: q = onhead(np.concatenate([[e.mean(0) + [0, 0, .003]], e]), np.array([(0, 1 + i, 1 + (i + 1) % 14) for i in range(14)])); q.F = q.F if np.cross(q.P[1] - q.P[0], q.P[2] - q.P[0])[2] > 0 else q.F[:, ::-1]; out.append(tag(Sh(np.concatenate([q.P, q.P - [0, 0, .001]]), np.concatenate([q.F, q.F[:, ::-1] + 15]), np.concatenate([q.A] * 2)), SM(DARK)))
        t = np.array([[s * (EC[0] + .0225), EC[1] + .002, EC[2] + .020], [s * .072, EC[1] + .003, EC[2] - .02], [s * .080, EC[1] + .003, .05], [s * .083, EC[1] - .002, .008]]); q = strip(spline(t, V01(6)), np.tile([s, 0, .2], (6, 1)), .003, .002, SM(DARK), HB); q.A = onhead(q.P, q.F).A; out.append(q)
    q = strip(np.array([[x, EC[1] + .003 + .002 * (1 - (x / .013) ** 2), EC[2] + .031] for x in np.linspace(-.012, .012, 5)]), np.tile([0, 0, 1.], (5, 1)), .0024, .0024, SM(DARK), HB); q.A = onhead(q.P, q.F).A; return out + [q]
add('glasses', 'worn', rims(False), (330, 90, 8)); add('shades', 'worn', rims(True), (380, 110, 12))
def mouthd(P): return np.hypot(P[:, 0] / .030, (P[:, 1] - MY) / .0115)
MY = bm.X[:nb][lipw[:nb] > .8][:, 1].mean(); say('입 높이', round(float(MY), 3), '눈', EC.round(3))
def face_shell(fn, off, mt, hem=.004):
    m = Sh(hd.P + normals(hd.P, hd.F) * off, hd.F, hd.A).clip(lambda P, A: np.where((P[:, 2] > -.02) & (P[:, 1] > .47), 1., -1.)).clip(fn); m = m.take(keepbig(m)); m.relax(3); [m.hem(L, hem, .004) for L in m.loops() if hem]; return tag(m, mt)
def beardd(P):
    """수염 자리 안쪽으로 들어온 깊이(m). 뺨 선, 입 둘레, 콧수염 위, 턱 밑"""
    x, y, z = abs(P[..., 0]), P[..., 1], P[..., 2]; top = np.interp(x, [0, .006, .022, .032, .045, .060, .074, .085], [MY + .0135, MY + .0165, MY + .013, MY + .002, MY - .004, MY + .012, MY + .046, MY + .080]) - y
    lip = (np.hypot(x / .029, (y - MY + .002) / .0125) - 1) * .012; low_ = y - (.533 - .10 * np.maximum(z - .08, 0) + .012 * ss(.06, .03, z)); back = z - .022; return np.minimum(np.minimum(top, lip), np.minimum(low_, back))
UVB = lambda P: (np.arctan2(abs(P[:, 0]), P[:, 2] - .02) / 1.75, (.655 - P[:, 1]) / .125)
add('beard', 'worn', [face_shell(lambda P, A: beardd(P) + .0065, .0014, Mt('beard', UVB, SKIN, HAIR, LIP), 0.)], (420, 190, 40))
add('mask', 'worn', [face_shell(lambda P, A: np.minimum(np.interp(abs(P[:, 0]), [0, .02, .05, .085], [MY + .050, MY + .038, MY + .026, MY + .018]) - P[:, 1], np.minimum(P[:, 1] - (MY - .050), P[:, 2] - .035)), .007, CL(WHITE), .004)], (320, 130, 44))
add('badge', 'worn', [patch(.42, .58, .285, .325, .018, SM(METAL), nu=2, nv=2, W=BPW)], (60, 24, 6))

# ───────────────────────── 적 장비 ─────────────────────────
say('적'); AR = lambda c=ITEM: Mt('armor', tile(3.), c)
def hoodup(u, v):
    a = u * 2 * pi; s = side_(a); t = lerp(.02, 2.15, v); p = skull(a, np.minimum(t, 1.9), .022 + .016 * ss(.3, 1.2, s) * sin(clamp(t / 1.9) * pi) + .003 * sin(a * 6 + t * 5)); k = ss(1.55, 2.15, t); return p + unit((p - C0) * [1, 0, 1]) * (.020 * k)[..., None] - np.array([0, 1., 0]) * (.075 * k)[..., None]
u, v = np.meshgrid(RING(36), V01(14)); q = onhead(hoodup(u, v).reshape(-1, 3), grid(14, 36, False, True), longw); outward(q, C0); q = q.clip(lambda P, A: np.where(P[:, 1] < .50, .5 - 0 * P[:, 1], .118 + .22 * (P[:, 1] - .70) - P[:, 2])); q.hem(max(q.loops(), key=lambda L: q.P[L][:, 2].mean()), .008, .03)
add('hood', 'foe', [tag(q, Mt('plain', tile(), TOP))], (740, 280, 48))
add('bala', 'foe', [face_shell(lambda P, A: np.hypot(np.maximum(abs(P[:, 0]) - .035, 0) / .020, (P[:, 1] - EC[1]) / .0165) - 1 + (P[:, 2] < .06), .004, CL(TIE), .002)], (620, 220, 60))
def goggle(mt, off=.017, h=.024):
    f = lambda a, y, o: skull(a, t_at(np.asarray(a), np.asarray(y)), o); return panel('g', f, -.62, .62, lambda u: EC[1] - .002 - h + .012 * np.exp(-((u - .5) / .09) ** 2), EC[1] + h - .002, off, .008, .005, 9, 3)
STRAP = lambda y, off, w=.026, mt=None: cap(lambda u, v: skull(u * 2 * pi, t_at(u * 2 * pi, y + 0 * u) + (v - .5) * w * 9, off), RING(26), V01(2), mt or CL(DARK), th=.002, c=C0)
add('goggles', 'foe', [headed(goggle(None), SM(PACK)), headed(goggle(None, .010, .028), SM(DARK)), STRAP(EC[1], .0095)], (520, 180, 40))
add('tac', 'foe', [dome(lambda a: lerp(.702, .628, ss(.8, 1.3, side_(a))), lambda a, v: .027 + .008 * ss(1, .3, v), 8, 32, AR()), headed(panel('r', lambda a, y, o: skull(a, t_at(np.asarray(a), np.asarray(y)), o), -.30, .30, .712, .752, .033, .010, .004, 4, 3), SM(DARK))] + [headed(panel('e', lambda a, y, o: skull(a, t_at(np.asarray(a), np.asarray(y)), o), s * 1.62 - .32, s * 1.62 + .32, .610, .672, .020, .016, .006, 4, 3), SM(DARK)) for s in (1, -1)], (760, 260, 70))
PT = {'chest': 1}; carrier = [patch(-.66, .66, .125, .385, .036, AR(), nu=8, nv=6, W=PT, th=.022), patch(pi - .84, pi + .84, .125, .385, .036, AR(), nu=8, nv=6, W=PT, th=.022)] + [patch(k * .40 - .17, k * .40 + .17, .075, .185, .056, Mt('pouch', tile(9.), ITEM), nu=3, nv=3, W={'chest': .7, 'spine': .3}, th=.026) for k in (-1, 0, 1)] + [strip(*neckstrap(s * .085, .36, .036), .046, .010, AR(), PT) for s in (1, -1)]
belt = lambda y, off, h: tag(outward(shell(lambda u, v: T0b(u * 2 * pi, y + h * (v - .5), off + .004 * sin(v * pi)), RING(28), V01(3), trunk), np.array([0, y, 0])), AR())
add('plate', 'foe', carrier + [belt(.145, .032, .07)], (1300, 440, 110))
def limb(fr, a0, a1, y0, y1, r, W, th=.012, top=0.):
    """팔다리를 감싸는 갑옷 조각. fr: 관절 행렬"""
    M_ = fr; f = lambda a, y, o: np.stack([sin(a) * (np.interp(y, [y0 if not callable(y0) else -.4, y1 if not callable(y1) else 0], r) + o), y, cos(a) * (np.interp(y, [y0 if not callable(y0) else -.4, y1 if not callable(y1) else 0], r) + o)], -1) @ M_[:3, :3].T + M_[:3, 3]
    p = panel('l', f, a0, a1, y0, y1, 0, th, .006, 9, 5, crown=.006); m = part(p, W); return tag(pair(m), AR())
def pauldron(k):
    C = JB['shL'][:3, 3] + [-.010, -.012, 0]; f = lambda a, t, o: C + np.stack([sin(t) * (.098 + o) * 1.0, cos(t) * (.090 + o), 0 * t], -1) * np.stack([cos(a), 1 + 0 * a, cos(a)], -1) + np.stack([0 * a, 0 * a, sin(a) * (.112 + o)], -1); return f
def pau(t0, t1, off, W): return tag(pair(part(panel('pa', pauldron(0), -1.15, 1.15, t0, t1, off, .012, .006, 10, 5), W)), AR())
heavy = [patch(-1.25, 1.25, .085, .425, .050, AR(), nu=14, nv=9, W=PT, th=.030), patch(pi - 1.2, pi + 1.2, .085, .44, .050, AR(), nu=12, nv=8, W=PT, th=.030), patch(-.85, .85, -.045, .080, .046, AR(), nu=9, nv=4, W={'spine': 1}, th=.020), patch(-.55, .55, -.19, -.05, .050, AR(), nu=6, nv=4, W={'hips': 1}, th=.016), belt(-.035, .046, .05),
    pau(-.45, .75, .030, {'chest': .45, 'shHL': .55}), pau(.68, 1.45, .018, {'shHL': .5, 'shL': .5}), pau(1.36, 1.95, .008, {'shL': 1}),
    limb(JB['elL'], .3, 2 * pi - .1, -.225, -.050, (.050, .066), {'elL': 1}, .012), limb(JB['hipL'], -1.0, 1.5, -.36, -.10, (.088, .108), {'hipL': 1}, .014), limb(JB['knL'], -.95, .95, -.075, .085, (.086, .090), {'knHL': 1}, .020), limb(JB['knL'], -1.25, 1.25, -.355, -.080, (.070, .084), {'knL': 1}, .014)]
add('heavy', 'foe', heavy, (3200, 1000, 260))
helm = dome(lambda a: lerp(.560, .545, ss(.8, 1.5, side_(a))), lambda a, v: .034 + .010 * ss(1, .3, v) - .010 * ss(.7, 1, v), 12, 32, AR()); ridge = headed(panel('rg', lambda a, y, o: skull(a, y, o), -.10, .10, .25, 1.30, .042, .012, .004, 2, 7), AR()); visor = headed(panel('v', lambda a, y, o: skull(a, t_at(np.asarray(a), np.asarray(y)), o), -.70, .70, EC[1] - .010, EC[1] + .008, .036, .004, .002, 9, 1), SM(PACK)); brow = headed(panel('b', lambda a, y, o: skull(a, t_at(np.asarray(a), np.asarray(y)), o), -.95, .95, EC[1] + .012, EC[1] + .040, .036, .014, .005, 9, 2), AR()); jaw = headed(panel('j', lambda a, y, o: skull(a, t_at(np.asarray(a), np.asarray(y)), o), -.75, .75, .560, EC[1] - .016, .034, .014, .006, 8, 4), AR())
add('helm', 'foe', [helm, ridge, visor, brow, jaw], (1100, 380, 90)); say('부품', len(PARTS))

# ───────────────────────── 공용 그림 묶음 ─────────────────────────
# people_a: 빨강=밝기, 초록=둘째 색 자리, 파랑=셋째 색 자리.  people_b: 빨강·초록=법선, 파랑=거칠기
SZ = 1024
REG = dict(head=(0, 0, 344, 512, .30, .395), knit=(344, 0, 168, 256, .50, .62), shirt=(512, 0, 168, 256, .50, .62), hoodie=(680, 0, 168, 256, .52, .62), suit=(848, 0, 176, 256, .50, .65),
           puffer=(344, 256, 168, 256, .56, .62), coat=(512, 256, 168, 256, .55, .93), vest=(680, 256, 168, 256, .52, .62), apron=(848, 256, 176, 256, .36, .75),
           sl_plain=(0, 512, 96, 256, .19, .56), sl_shirt=(96, 512, 96, 256, .19, .56), sl_rib=(192, 512, 96, 256, .21, .56), sl_puff=(288, 512, 96, 256, .25, .56), skirt=(384, 512, 160, 256, .55, .52), pleat=(544, 512, 160, 256, .55, .44), hair=(704, 512, 192, 256, .14, .24), hand=(896, 512, 128, 256, .10, .24),
           jeans=(0, 768, 144, 256, .22, .95), slacks=(144, 768, 128, 256, .24, .95), gown=(272, 768, 128, 256, .60, .87), shoe=(400, 768, 144, 128, .29, .13), boot=(400, 896, 144, 128, .29, .13), heel=(544, 768, 96, 128, .28, .13), eye=(640, 768, 64, 64, .03, .03), smooth=(640, 832, 32, 64, .1, .2), body=(672, 832, 32, 64, .1, .2),
           plain=(704, 768, 128, 128, .17, .17), rib=(832, 768, 96, 128, .11, .11), straw=(928, 768, 96, 128, .12, .12), armor=(704, 896, 128, 128, .33, .33), pack=(832, 896, 96, 128, .13, .39), pouch=(928, 896, 96, 128, .11, .11), beard=(544, 896, 160, 128, .13, .125))
FINE = False; SZC = 1024; REGC = dict(head=(0, 0, 688, 1024, .30, .395), beard=(688, 0, 320, 256, .13, .125), hand=(688, 256, 128, 256, .10, .24), eye=(816, 256, 128, 128, .03, .03), smooth=(944, 256, 32, 64, .1, .2), tooth=(976, 256, 32, 64, .1, .2))      # 가장 가까이 잡는 머리(c_body)만 쓰는 그림: 얼굴, 눈, 수염이 두 배로 촘촘하다
g_ = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
def ridge_(X, Y, ang, wl, st, seed, n=2):
    """천의 주름: ang 방향으로 길게 늘어난 능선. 0~1"""
    c, s = cos(ang), sin(ang); u, v = (X * c + Y * s) / (wl * st), (-X * s + Y * c) / wl; q = fbm(np.stack([u, v, 0 * u + seed * 1.7], -1), 1., n, seed); return (1 - abs(2 * q - 1)) ** 2
def paint(name, X, Y, a, t):
    """칸마다 (밝기, 초록, 파랑, 높이 m, 거칠기 배율). X: 가운데(앞)에서 잰 가로 m, Y: 위에서 잰 세로 m"""
    P = np.stack([X, Y, 0 * X], -1); n1, n2 = fbm(P, 14, 4, 3), fbm(P, 90, 3, 5); S = 1 + .10 * (n1 - .5) + .08 * (n2 - .5); G = 0 * X; B = 0 * X; Hh = .00025 * n2; Q = 1 + .12 * (n2 - .5); line = lambda d, w=.0016: g_(d, 0, w)
    def seam(d, dep=.0012, st=True):
        nonlocal S, Hh; k = line(d, .0022); S = S * (1 - .32 * k); Hh = Hh - dep * k
        if st: S = S * (1 + .10 * line(abs(d) - .0055, .0012))
    def folds(amp, *L):
        nonlocal S, Hh
        for ang, wl, st, sd, w in L: q = ridge_(X, Y, ang, wl, st, sd) * w; Hh = Hh + amp * q; S = S * (1 - .13 * w * ss(.35, .0, q) + .05 * q)
    dots = lambda x0, ys, r: np.max([ss(r * 1.15, r * .85, np.hypot(X - x0, Y - y)) for y in ys], 0)
    if name in ('knit', 'shirt', 'hoodie', 'suit', 'coat', 'vest'):
        am = dict(knit=.0055, shirt=.0060, hoodie=.0085, suit=.0035, coat=.0050, vest=.0030)[name]; hi = Y.max(); w0 = ss(.05, .16, Y)
        folds(am, (.9, .055, 3.2, 1, w0 * ss(.05, .20, X) * ss(.42, .20, Y)), (-.5, .065, 3.5, 2, ss(.24, .45, Y) * (1 - .6 * ss(.55, .62, Y))), (.12, .050, 4., 3, ss(.40, .52, Y) * ss(.62, .56, Y) * .8), (1.45, .09, 3., 4, w0 * .6))
    if name == 'knit': k = ss(.556, .560, Y); seam(Y - .552, .0008); seam(X - .25, .0006, False)
    if name == 'shirt':
        e = X - .0165; Hh = Hh + .0014 * ss(.0015, -.0015, e); S = S * (1 - .30 * line(e, .0018)); bt = dots(0, np.arange(.055, .56, .082), .0058); G = np.maximum(G, bt * .9); Hh = Hh + .0012 * bt; seam(Y - .085, .0007); seam(X - .25, .0008)
        px, py = abs(X - .082) - .036, abs(Y - .200) - .042; d = np.maximum(px, py); S = S * (1 - .26 * line(d, .0016)); Hh = Hh + .0010 * ss(.001, -.001, d); S = S * (1 - .22 * line(Y - .176, .0014) * (d < 0)); seam(Y - .565, .0008)
    if name == 'hoodie':
        py = Y - .42; ed = np.interp(Y, [.42, .50], [.075, .125]); d = np.maximum(np.maximum(X - ed, .42 - Y), Y - .530); Hh = Hh + .0030 * ss(.003, -.003, d); S = S * (1 - .34 * line(d, .0026)); k = ss(.530, .533, Y); S = S * (1 - .16 * k * (sin(X * 2 * pi / .0085) * .5 + .5)); Hh = Hh + .0012 * k * sin(X * 2 * pi / .0085); seam(Y - .531, .0016); seam(X - .26, .001)
    if name == 'suit':
        e = X - .010; k = ss(.34, .35, Y); Hh = Hh + .0018 * k * ss(.0015, -.0015, e); S = S * (1 - .42 * line(e, .0018) * k); bt = dots(0, (.365, .445), .0082); G = np.maximum(G, bt); Hh = Hh + .0015 * bt
        d = np.maximum(abs(X - .100) - .042, abs(Y - .530) - .017); S = S * (1 - .40 * line(d, .0018)); Hh = Hh + .0014 * ss(.0012, -.0012, d); d2 = np.maximum(abs(X - .092) - .030, abs(Y - .215 + (X - .09) * .12) - .006); S = S * (1 - .40 * line(d2, .0016)); seam(X - .062 - .03 * ss(.2, .5, Y), .0007, False); seam(X - .27, .0009, False); seam(X - .497, .0008, False)
    if name == 'coat':
        e = X - .014; k = ss(.22, .23, Y); Hh = Hh + .0022 * k * ss(.0018, -.0018, e); S = S * (1 - .45 * line(e, .0024) * k); bt = dots(0, (.27, .37, .47, .57), .0115); G = np.maximum(G, bt); Hh = Hh + .002 * bt
        q = X - .110 - (Y - .55) * .25; d = np.maximum(abs(q) - .012, abs(Y - .55) - .075); S = S * (1 - .40 * line(d, .0022)); Hh = Hh + .0018 * ss(.0015, -.0015, d); seam(Y - .515, .0014, False); seam(X - .30, .001); d = np.maximum(X - .55 + .07, abs(Y - .515) - .022); S = S * (1 - .3 * line(np.maximum(.46 - X, abs(Y - .515) - .022), .002)); Hh = Hh + .0002 * fbm(P, 300, 2, 8); Q = Q * 1.05
    if name == 'puffer':
        h = (.47 - Y) + .062; q = abs(sin(pi * h / .072)); S = S * (.62 + .38 * ss(0, .35, q)); Hh = Hh + .004 * q ** .6 + .0024 * ridge_(X, Y, 1.5, .022, 3, 6) * ss(.7, .1, q); k = ss(.0075, .0055, X); B = np.maximum(B, k * .8); S = S * (1 - .3 * line(X - .011, .002)); Q = Q * .62
    if name == 'vest':
        k = np.maximum(ss(.031, .029, abs(Y - .435)), np.maximum(ss(.026, .024, abs(Y - .300)), ss(.024, .022, abs(X - .098)) * ss(.30, .29, Y))); G = np.maximum(G, k * .95); S = S * (1 - .25 * line(k - .5, .2)); z = ss(.006, .004, X); B = np.maximum(B, z); S = S * (1 - .25 * line(X - .010, .002)); Q = Q * (1 - .35 * k)
    if name == 'apron':
        d = np.maximum(X - .105, abs(Y - .44) - .065); S = S * (1 - .30 * line(d, .002)); Hh = Hh + .0014 * ss(.0014, -.0014, d); S = S * (1 - .2 * line(X, .0014) * (d < 0)); folds(.005, (1.5, .07, 5, 3, ss(.3, .7, Y)), (.3, .06, 3, 5, ss(.24, .30, Y) * ss(.4, .32, Y)))
    if name.startswith('sl_'):
        el = g_(Y, .285, .085); folds(dict(sl_plain=.0050, sl_shirt=.0055, sl_rib=.0075, sl_puff=.0010)[name], (.28, .034, 3.4, 1, el), (-.32, .040, 3.2, 2, el), (.1, .030, 4., 3, ss(.36, .47, Y)), (1.2, .06, 3.5, 4, ss(.20, .05, Y)), (.15, .045, 3, 6, ss(.02, .1, Y) * .45))
        if name == 'sl_shirt': seam(Y - .468, .0012); bt = dots(.075, (.492,), .0055); G = np.maximum(G, bt)
        if name == 'sl_rib': k = ss(.468, .472, Y); S = S * (1 - .18 * k * (sin(X * 2 * pi / .0075) * .5 + .5)); Hh = Hh + .0012 * k * sin(X * 2 * pi / .0075); seam(Y - .470, .0018)
        if name == 'sl_puff': q = abs(sin(pi * (Y + .02) / .072)); S = S * (.62 + .38 * ss(0, .35, q)); Hh = Hh + .004 * q ** .6 + .0024 * ridge_(X, Y, 1.5, .020, 3, 6) * ss(.7, .1, q); Q = Q * .62
    if name in ('jeans', 'slacks'):
        kn = g_(Y, .49, .10); hip_ = g_(Y, .16, .07); j = name == 'jeans'
        folds(.0062 if j else .0045, (.35, .036, 3.4, 1, kn), (-.30, .040, 3.2, 2, kn), (.05, .026, 5., 3, ss(.80, .90, Y)), (-.75, .050, 3.6, 4, hip_ * ss(.0, .05, X)), (1.35, .075, 4., 5, .5 + 0 * X))
        seam(X - .110, .0014, j)
        if j: S = S * (1 + .34 * ss(.075, .0, X) * (g_(Y, .30, .16) * .8 + g_(Y, .50, .07)) - .10 * ss(.1, .2, X) + .16 * (fbm(P, 260, 2, 9) - .5)); d = np.hypot((X - .125) / .055, (Y - .055) / .060) - 1; S = S * (1 - .28 * line(d * .055, .002)); G = np.maximum(G, .22 * line(abs(X - .110) - .0050, .0010)); seam(Y - .915, .0012)
        else: Hh = Hh + .0030 * g_(X, 0, .003) + .0030 * g_(X, .235, .003); S = S * (1 + .10 * g_(X, 0, .003))
    if name in ('skirt', 'gown'):
        folds(.0075, (1.5, .060, 7, 2, ss(.05, .25, Y)), (1.62, .10, 6, 4, ss(.1, .5, Y))); seam(Y - .035, .0014, False)
        if name == 'gown':
            c = .052; ix, iy = np.floor(X / c), np.floor(Y / c + .5 * np.mod(np.floor(X / c), 2)); fx, fy = X / c - ix - .5, Y / c + .5 * np.mod(ix, 2) - iy - .5; an = np.arctan2(fy, fx) + ix * 1.3 + iy; rr = np.hypot(fx, fy); G = np.maximum(G, .62 * ss(.030, -.030, rr - .16 - .07 * cos(an * 5))); S = S * (1 - .25 * ss(.06, .03, rr))
    if name == 'pleat': q = np.mod(a * 12, 1); S = S * (.70 + .42 * q) * (1 - .3 * ss(.92, 1, q)); Hh = Hh + .009 * q; seam(Y - .035, .0012, False); st = np.maximum(line(Y - .385, .003), line(Y - .398, .0016)); G = np.maximum(G, .0 * st)
    if name == 'hair':
        q = noise(np.stack([a * 26 + .6 * sin(t * 5), t * 1.6, 0 * a], -1), 1, 3); q2 = noise(np.stack([a * 74 + 1.2 * sin(t * 4 + 1), t * 3., 0 * a], -1), 1, 5); q3 = noise(np.stack([a * 9 + .4 * sin(t * 6), t * 1.1, 0 * a], -1), 1, 9); S = .50 + .42 * q + .34 * q2 + .22 * q3; S = S * (1 - .15 * ss(.75, 1, t)); Hh = .0030 * q + .0016 * q2 + .003 * q3; Q = .80 + .25 * q2
    if name == 'hand': S = 1 + .10 * (n1 - .5) - .10 * ridge_(X, Y, .0, .010, 5, 2) * ss(.09, .20, Y); Hh = .0012 * ridge_(X, Y, .1, .010, 3, 4) * ss(.1, .2, Y)
    if name in ('shoe', 'boot', 'heel'):
        z, y = a, (1 - t) * .13                                                                                       # z 0 뒤꿈치 → 1 앞코, y 바닥에서 높이
        if name == 'shoe': so = ss(.0255, .0235, y); G = np.maximum(G, so); S = S * (1 - .35 * line(y - .0245, .0014)); lace = ss(.44, .47, z) * ss(.74, .71, z) * ss(.046, .050, y) * ss(.35, .65, sin(z * 2 * pi / .034)); G = np.maximum(G, lace); S = S * (1 - .25 * (lace > .3)); d = z - .80 - (y - .03) * 1.5; S = S * (1 - .3 * line(d, .008)) * (1 - .10 * (d > 0)); d = abs(z - .30 - (y - .03) * 2.2) - .05; S = S * (1 + .22 * ss(.01, -.01, d)); Hh = Hh + .001 * ss(.01, -.01, d) + .0012 * lace; S = S * np.where(y < .0235, 1 - .16 * (sin(z * 2 * pi / .02) > .6), 1)
        if name == 'boot': so = ss(.0315, .0295, y); S = S * (1 - .72 * so) * (1 - .45 * line(y - .031, .0016)); lace = ss(.42, .45, z) * ss(.72, .69, z) * ss(.056, .060, y) * ss(.45, .65, sin(z * 2 * pi / .040)); S = S * (1 - .55 * lace); d = z - .78 - (y - .03) * 1.2; S = S * (1 - .35 * line(d, .008)); S = S * (1 + .10 * ridge_(X, Y, .3, .02, 2, 4)); Hh = Hh + .002 * ridge_(X, Y, .5, .018, 2.5, 3) * g_(z, .66, .10)
        if name == 'heel': rim = np.interp(z, [0, .16, .30, .62, .74, 1], [.072, .068, .044, .034, .050, .06]); G = np.maximum(G, ss(-.0010, .0012, y - rim)); S = S * (1 - .4 * line(y - rim, .0016)); Q = Q * .7
    if name == 'eye':
        x, y = a * 2 - 1, t * 2 - 1; q = np.arcsin(clamp(np.hypot(x, y))); an = np.arctan2(y, x); G = ss(.455, .425, q); fb = noise(np.stack([cos(an) * 12, sin(an) * 12, q * 6], -1), 1, 2); S = np.where(q < .44, (.55 + 1.1 * fb + .5 * ss(.2, .40, q)) * (1 - .6 * ss(.36, .45, q)), .96 - .30 * ss(.6, 1.2, q)) * ss(.165, .195, q); S = S * (1 - .45 * ss(-.05, -.45, y)); hl = clamp(ss(.080, .044, np.hypot(x + .10, y + .075)) + .5 * ss(.040, .020, np.hypot(x - .13, y - .11))) if FINE else ss(.085, .055, np.hypot(x + .13, y + .16)); S = lerp(S, 1.6, hl); G = G * (1 - hl); Hh = 0 * X; Q = .15 + 0 * X
    if name == 'smooth': S = 1 + 0 * X; Hh = 0 * X; Q = .42 + 0 * X
    if name == 'tooth': S = .4 + 0 * X; Hh = 0 * X; Q = .35 + 0 * X                                                      # 이: 입속 그늘을 색에 미리 넣는다. 그늘 값(dim)은 간접광만 줄여서 한낮의 햇빛에는 이만 밝게 떴다
    if name == 'body': S = 1 + .06 * (n1 - .5); Hh = 0 * X
    if name == 'plain': S = 1 + .10 * (n1 - .5) + .10 * (fbm(P, 400, 2, 4) - .5); folds(.0022, (.4, .045, 3, 2, .8 + 0 * X), (-1., .05, 3, 5, .6 + 0 * X))
    if name == 'rib': q = sin(X * 2 * pi / .0092) * .5 + .5; S = .72 + .34 * q + .10 * (n2 - .5); Hh = .0018 * q + .0004 * sin(Y * 2 * pi / .005)
    if name == 'straw': q = sin((X + Y) * 2 * pi / .010) * .5 + .5; p2 = sin((X - Y) * 2 * pi / .010) * .5 + .5; k = np.maximum(q, p2); S = .62 + .48 * k + .2 * (n2 - .5); Hh = .0012 * k
    if name == 'armor': sc = ridge_(X, Y, .6, .010, 14, 3) ** 6 * ss(.5, .7, n1) + ridge_(X, Y, -.9, .012, 12, 7) ** 6 * ss(.45, .7, fbm(P, 11, 3, 9)); S = .92 + .30 * (n1 - .5) + .55 * clamp(sc) + .12 * (n2 - .5); Hh = .0004 * n1 - .0004 * clamp(sc); Q = .62 + .5 * (n1 - .5)
    if name == 'pack':
        d = np.maximum(abs(X - 0) - .108, abs(Y - .205) - .172); seam(d, .0016); d2 = np.maximum(X - .082, abs(Y - .275) - .066); seam(d2 - .006, .001, False); k = ss(.0038, .0024, abs(Y - .222)) * (X < .082); B = np.maximum(B, k); k2 = ss(.0038, .0024, abs(d + .020)) * (Y < .16); B = np.maximum(B, k2 * .9); folds(.003, (.4, .05, 2.5, 3, .8 + 0 * X))
    if name == 'pouch': q = np.mod(Y / .026, 1); k = ss(.12, .2, q) * ss(.62, .54, q); S = .82 + .30 * k + .08 * (n2 - .5); Hh = .0016 * k; S = S * (1 - .4 * line(np.mod(X, .036) - .018, .0016) * k)
    return S, G, B, Hh, Q
def paint_head(w, h):
    """얼굴: 텍셀마다 머리 겉면의 점을 찾아 눈썹, 입술, 머리선, 홍조, 그늘을 그린다"""
    u, t = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); a = np.interp(u, HU[1], HU[0]); y = .775 - t * .395; P = np.zeros((h, w, 3)); N = np.zeros((h, w, 3)); Fi = np.zeros((h, w), int); hN = normals(hd.P, hd.F)
    for j in range(h):
        for i in range(w):
            d = np.array([sin(a[j, i]), 0, cos(a[j, i])]); o = np.array([0, y[j, i], .02]) + d * .3; q = SK.ray_cast(o.tolist(), (-d).tolist(), .3)
            if q[0] is None: P[j, i] = o - d * .3; N[j, i] = d; Fi[j, i] = -1
            else: P[j, i] = q[0]; N[j, i] = q[1]; Fi[j, i] = q[2]
    L = np.zeros(h * w); m = Fi.ravel() >= 0; NHD = Near(hd.P, hd.F); sr = Near(bm.X, group('body')); lw = sr(hd.P, lipw)[0]; L[m] = NHD(P.reshape(-1, 3)[m], lw)[0]; L = blur(L.reshape(h, w), .8, .8, False); sN = np.zeros((h * w, 3)); sN[m] = NHD(P.reshape(-1, 3)[m], hN)[0]; k = 2; ao = np.zeros((h // k, w // k)); Pk, Nk = P[::k, ::k][:h // k, :w // k], sN.reshape(h, w, 3)[::k, ::k][:h // k, :w // k]
    ao = sky(Pk.reshape(-1, 3), Nk.reshape(-1, 3), SK, 28, .12, .001).reshape(ao.shape); ao = blur(np.repeat(np.repeat(ao, k, 0), k, 1), 1.6, 1.6, False); ao = np.pad(ao, ((0, h - ao.shape[0]), (0, w - ao.shape[1])), 'edge')
    x, yy, z = abs(P[..., 0]), P[..., 1], P[..., 2]; ex, ey, ez = EC; blob = lambda cx, cy, cz, r: np.exp(-(((x - cx) / r[0]) ** 2 + ((yy - cy) / r[1]) ** 2 + ((z - cz) / r[2]) ** 2)); n1, n2, n3 = fbm(P, 45, 4, 1), fbm(P, 300, 3, 4), noise(P, 620, 5)
    S = 1 + .10 * (n1 - .5) + .05 * (n2 - .5); S = S * (.42 + .58 * ss(.10, .86, ao)); front = z > .045
    red = .55 * blob(0, (ey + MY) / 2 - .004, .16, (.018, .016, .03)) + .42 * blob(.047, MY + .032, .125, (.022, .020, .04)) + .45 * blob(.080, .635, .02, (.02, .035, .03)); B = clamp(L * .72 + red * .30)
    r = np.sqrt(((P - np.where(P[..., :1] > 0, EC, EC * [-1, 1, 1])) ** 2).sum(-1)); R0 = EYE['L'][1]; lid = ss(R0 + .0042, R0 + .0010, r) * front; S = S * (1 - .72 * lid * np.where(yy > ey - .002, 1, .45)); sock = blob(ex, ey + .004, ez + .01, (.026, .017, .03)); S = S * (1 - .24 * sock)
    ny_ = (ey + MY) / 2; S = S * (1 - .26 * blob(.0165, ey + .001, ez + .014, (.007, .011, .02))) * (1 - .24 * blob(.0165, ny_ - .010, .140, (.0065, .013, .02))) * (1 - .15 * blob(.0165, ny_ + .010, .142, (.006, .016, .02))) * (1 - .15 * blob(.027, MY + .012, .130, (.006, .013, .03))) * (1 - .24 * blob(0, MY - .0145, .145, (.017, .0050, .03))) * (1 - .14 * blob(.060, MY + .010, .095, (.018, .024, .04))) * (1 + .10 * blob(0, ny_ + .004, .165, (.006, .026, .02))) * (1 + .07 * blob(.048, ey - .024, .125, (.016, .010, .03)))      # 눈구석, 코 옆, 팔자, 턱 위, 볼 밑은 어둡게, 콧등과 광대는 밝게
    crease = g_(yy, ey + .0098 - .10 * (x - ex) ** 2 / .02, .0012) * ss(.014, .008, abs(x - ex)) * front; S = S * (1 - .28 * crease)
    mid = ey + .0225 + .0042 * ss(.012, .036, x) - .0080 * ss(.036, .062, x); th = .0046 * ss(.008, .018, x) * ss(.064, .040, x) + 1e-4; hn = noise(np.stack([x * 260 + (yy - mid) * 700, (yy - mid) * 1300 - x * 420, z * 60], -1)); br = ss(1.30, .30, abs(yy - mid) / th) * front; brow = br * ss(.008, .014, x) * ss(.10, .40, hn + .45 * br) * (ss(.068, .060, x) if FINE else 1); G = brow * .88
    hl = np.interp(np.arctan2(x, z - C0[2]), HLA, HLY); st = noise(np.stack([np.arctan2(x, z - .03) * 60, yy * 60, 0 * x], -1)); sc = ss(-.010, .010, yy - hl + (st - .5) * .022); G = np.maximum(G, sc * .95); S = np.where(sc > .5, S * .9, S)
    line_ = g_(yy, MY + .0005 * cos(x * 200), .0012) * ss(.023, .016, x) * front; S = S * (1 - .42 * line_); nas = blob(.0080, (ey + MY) / 2 - .0175, .150, (.0048, .0030, .02)); S = S * (1 - .55 * nas); fil = blob(0, MY + .013, .16, (.0035, .006, .03)); S = S * (1 - .10 * fil)
    H_ = -.00012 * ss(.6, .8, n3) + .0005 * (n1 - .5) - .0007 * line_ + .0004 * brow + .0005 * sc * st - .0004 * L * ss(.4, .7, noise(np.stack([x * 420, yy * 60, 0 * x], -1))); Q = 1 - .16 * L * 1.6 - .12 * clamp(blob(0, (ey + MY) / 2, .165, (.018, .035, .04)) + blob(0, .69, .14, (.05, .022, .04))) + .12 * sc
    return S, G, B, H_, Q
def paint_beard(a, t, face):
    """수염: 안쪽은 털, 가장자리는 성긴 털을 지나 얼굴 그림(face)과 똑같은 살로"""
    th, y = a * 1.75, .655 - t * .125; P = np.zeros((*a.shape, 3))
    for k in np.ndindex(a.shape): d = np.array([sin(th[k]), 0, cos(th[k])]); q = SK.ray_cast((np.array([0, y[k], .02]) + d * .3).tolist(), (-d).tolist(), .3)[0]; P[k] = q if q is not None else [0, y[k], .02]
    st = noise(np.stack([th * 95 + y * 160, y * 210, 0 * a], -1)); s2 = noise(np.stack([th * 210, y * 420, 0 * a + 3], -1)); d = beardd(P); G = ss(-.0035, .0060, d + (st - .5) * .0075 + (s2 - .5) * .004); chin = np.exp(-(P[..., 0] / .02) ** 2 - ((P[..., 1] - MY + .030) / .016) ** 2)
    fh, fw = face[0].shape; ix = np.clip((hu(th) * fw).astype(int), 0, fw - 1), np.clip(((.775 - y) / .395 * fh).astype(int), 0, fh - 1); S, _, B, Hh, Q = (x[ix[1], ix[0]] for x in face); G = clamp(G) * .96
    return lerp(S, .95 - .32 * (1 - st) + .08 * chin, G), G, B * (1 - G), Hh * (1 - G) + .0006 * G * st, lerp(Q, 1.12, G)
def atlas(REG=REG, SZ=SZ):
    global FINE; FINE = REG is REGC                                                                                       # 가까운 머리의 그림만 눈의 반짝임을 눈동자 쪽으로 옮긴다. 무리의 그림은 그대로
    A = np.zeros((SZ, SZ, 3), np.float32); A[..., 0] = 1 / 1.6; Bm = np.zeros((SZ, SZ, 3), np.float32); Bm[:] = (.5, .5, .5)
    for name, (x0, y0, w, h, mx, my) in REG.items():
        a, t = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); S, G, B, Hh, Q = (face := paint_head(w, h)) if name == 'head' else paint_beard(a, t, face) if name == 'beard' else paint(name, a * mx, t * my, a, t); du, dv = mx / w, my / h
        if name == 'head': du = .30 / w * np.interp(np.interp(a, HU[1], HU[0]), [0, .7, 2, pi], [.62, .9, 1.5, 1.6])
        gx, gy = np.gradient(Hh, axis=1) / du, np.gradient(Hh, axis=0) / dv; r = np.maximum(1 / du, 1 / dv); nx, ny = -gx * r * du, -gy * r * dv; l = np.sqrt(nx ** 2 + ny ** 2 + 1); s_ = (slice(y0, y0 + h), slice(x0, x0 + w)); A[s_] = np.stack([clamp(S / 1.6), clamp(G), clamp(B)], -1); Bm[s_] = np.stack([nx / l * .5 + .5, ny / l * .5 + .5, clamp(Q * .5)], -1)
    return A, Bm

# ───────────────────────── 단순화와 묶기 ─────────────────────────
PN = list(PARTS); GR = {}                                                                                          # 부품 번호는 목록 순서 + 1
def smooth(k, x, n=3):
    """이웃한 점끼리 고르게"""
    e = np.concatenate([k.F[:, [0, 1]], k.F[:, [1, 2]], k.F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    for _ in range(n): s = x.copy(); c = np.ones(len(x)); np.add.at(s, e[:, 0], x[e[:, 1]]); np.add.at(c, e[:, 0], 1); x = s / c
    return x
CLOSE = 1 << 30                                                                                                    # 가장 가까운 머리의 삼각형 수(줄이지 않는다)
MIRROR = {'head', 'knit', 'shirt', 'hoodie', 'suit', 'puffer', 'coat', 'vest', 'apron', 'skirt', 'pleat', 'gown'}
def halves(m, n):
    """가운데에서 갈라 반쪽만 줄이고 거울로 붙인다. 그림이 좌우 거울이라 가운데를 가로지르는 큰 삼각형이 있으면 무늬가 뭉개진다"""
    h = Sh(m.P, m.F, m.A).clip(lambda P, A: P[:, 0]); P, F = deci(h.P, h.F, n // 2, False, m.keep(h.P) if hasattr(m, 'keep') else None); mid = abs(P[:, 0]) < 2e-4; P = P.copy(); P[mid, 0] = 0; o = np.where(mid, np.arange(len(P)), np.arange(len(P)) + len(P)); Q = np.vstack([P, P * [-1, 1, 1]]); G = np.vstack([F, o[F[:, ::-1]]]); u, i = np.unique(G, return_inverse=True); return Q[u], i.reshape(-1, 3)
def lod(m, n, src=None):
    """조각 하나를 n 삼각형으로. 값(뼈, 이동량, 법선, 재질)은 원본 면에서 옮긴다"""
    P, F = halves(m, n) if src and n < len(m.F) and m.mats[0].reg in MIRROR else deci(m.P, m.F, n, getattr(m, 'sym', False), m.keep(m.P) if hasattr(m, 'keep') else None); k = Sh(P, F, np.zeros((len(P), NA))); A37 = np.pad(m.A, ((0, 0), (0, NA - m.A.shape[1])))
    if P is m.P: k.A, k.N, k.NF, k.M = A37, m.N, m.NF, m.M
    else:
        q = Near(m.P, m.F); fl = normals(P, F); k.A, k.N, k.NF = q(P, A37, m.N, m.NF, N=fl); q(P[F].mean(1)); k.M = m.M[q.face]
        g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); fl = normals(P, F); bad = np.sum(k.N * fl, -1) < .2; k.N[bad], k.NF[bad] = fl[bad], fl[bad]           # 얇은 천은 반대쪽 면을 집을 수 있다
    if getattr(m, 'legs', False): legs(k)
    k.N, k.NF = unit(k.N), unit(k.NF); k.mats = m.mats; k.ao = getattr(m, 'ao', None); return k
def pack_mesh(L, REG=REG, SZ=SZ):
    """[(부품 번호, 조각)] → 정점 배열 묶음"""
    O = dict(pos=[], nor=[], uv=[], bone=[], wgt=[], slot=[], fem=[], nfem=[], fat=[], gasp=[], old=[], face=[]); I = []; base = 0
    for pn, k in L:
        for mi, mt in enumerate(k.mats):
            F = k.F[k.M == mi]
            if not len(F): continue
            u, i = np.unique(F, return_inverse=True); P, A = k.P[u], k.A[u]; x0, y0, w, h, *_ = REG[mt.reg]; a, t = mt.uv(P); a, t = clamp(a, .5 / w, 1 - .5 / w), clamp(t, .5 / h, 1 - .5 / h); W = A[:, :25].clip(0); o = np.argsort(-W, 1, kind='stable')[:, :4]; q = np.take_along_axis(W, o, 1); q /= q.sum(1, keepdims=True); b = np.round(q * 255).astype(int); b[:, 0] += 255 - b.sum(1); o = np.where(b > 0, o, 0)
            O['pos'].append(P); O['nor'].append(k.N[u]); O['uv'].append(np.stack([(x0 + a * w) / SZ, (y0 + t * h) / SZ], -1)); O['bone'].append(o); O['wgt'].append(b); O['slot'].append(np.stack([0 * u + mt.a + 16 * mt.b, 0 * u + mt.c, 0 * u + pn, np.round(k.aov[u] * 255).astype(int)], -1)); O['fem'].append(A[:, 25:28]); O['nfem'].append(k.NF[u] - k.N[u]); O['fat'].append(A[:, 28:31]); O['gasp'].append(A[:, 31:34]); O['old'].append(A[:, 34:37]); O['face'].append(A[:, 37:NA]); I.append(i.reshape(-1, 3) + base); base += len(u)
    return {k: np.concatenate(v) for k, v in O.items()}, np.concatenate(I)
if __name__ == '__main__':
    say('단순화'); OUT3 = {}; body_occ = [(bm.X, group('body'))]
    for pn, name in enumerate(PN, 1):
        grp, pieces, n0, n1, n2 = PARTS[name]; tot = sum(len(m.F) for m in pieces); skinny = grp == 'skin'; occ = [(m.P, m.F) for m in pieces if not (name == 'head' and m is not pieces[0])] + ([] if name == 'head' else body_occ); o = np.cumsum([0] + [len(p) for p, _ in occ]); tree = bvh(np.concatenate([p for p, _ in occ]), np.concatenate([f + k for (_, f), k in zip(occ, o)]))
        for lv, n in enumerate((n0, n1, n2, 0)[:4 if name in ('head', 'hand', 'beard') else 3]):                           # 넷째 단계: 얼굴을 가까이 잡을 때만 쓰는 머리(c_body). 표정 모양키를 갖는다
            if lv == 3 and name == 'hand': OUT3[(3, grp, name)] = OUT3[(0, grp, name)]; continue
            if name == 'beard':                                                                                       # 줄인 얼굴의 면을 그대로 떠서 살짝 띄운다. 그래야 얼굴이 뚫고 나오지 않고 표정도 함께 움직인다
                h = OUT3[(lv, 'skin', 'head')][0][1]; d = beardd(h.P); F = h.F[(d[h.F] > -.004).any(1) & (h.P[h.F][:, :, 2] > 0).all(1)]; u, i = np.unique(F, return_inverse=True); k = Sh(h.P[u] + h.N[u] * (.0003 + .0011 * ss(-.006, .003, d[u]))[:, None], i.reshape(-1, 3), h.A[u]); k.N, k.NF, k.mats, k.aov = h.N[u], h.NF[u], pieces[0].mats, h.aov[u]; k.M = np.zeros(len(k.F), int); OUT3.setdefault((lv, grp, name), []).append((pn, k)); continue
            for m in pieces + ([TEETH] if lv == 3 and name == 'head' else []):
                if lv in (1, 2) and name == 'head' and m is pieces[2]: continue                                          # 멀리서는 입속이 점으로만 보인다
                if lv == 0: m.N = normals(m.P, m.F); m.NF = normals(m.P + m.A[:, 25:28], m.F)
                if lv in (1, 2) and hasattr(m, 'shut'): m = m.shut
                k = lod(m, CLOSE if m is pieces[0] else len(m.F), 0) if lv == 3 else lod(m, 60 >> lv if name == 'head' and m is pieces[2] else (len(m.F) >> lv) if name == 'head' and m is pieces[1] else n - (300 >> lv) if name == 'head' else max(int(n * len(m.F) / tot), 4) if len(pieces) > 1 or n < tot else len(m.F), lv); k.aov = np.full(len(k.P), getattr(m, 'dim', 1.)) if name in ('head', 'hand') else sky(k.P, k.N, tree, 20, .16, .003) * .8 + .2; k.aov = smooth(k, k.aov); OUT3.setdefault((lv, grp, name), []).append((pn, k))
    say('묶기', {lv: sum(len(k.F) for (l, g, n), L in OUT3.items() if l == lv for _, k in L) for lv in range(3)})
    MESH = {}
    for (lv, grp, name), L in OUT3.items():
        # 안 입은 부품도 정점은 셰이더를 지나간다. 그래서 자주 같이 쓰는 것끼리만 묶는다: 가까이는 부품마다, 멀리는 윗옷과 아래옷만 따로
        kind = 'body' if name in ('head', 'hand', 'beard') else 'limb' if grp in ('skin', 'foot') else grp if grp in ('top', 'low', 'hair', 'foe') else 'gear' if name in ('vest', 'apron', 'backpack', 'packwide', 'packpuff', 'camera', 'scarf') else 'prop' if name in ('vshirt', 'tie', 'mask', 'badge', 'glasses', 'shades', 'phones') else 'hat'; key = 'c_body' if lv == 3 else f'n_{"body" if kind == "body" else name}' if lv == 0 else f'{"_mf"[lv]}_{name if kind in ("top", "low") else kind}'; MESH.setdefault(key, []).extend(L)
    MESH = {k: pack_mesh(L, *((REGC, SZC) if k == 'c_body' else ())) for k, L in MESH.items()}; say({k: (len(v[1]), len(v[0]['pos'])) for k, v in MESH.items()})
    A, Bm = atlas(); AC, BC = atlas(REGC, SZC); say('그림')
    import io, json, struct
    from PIL import Image
    def img(a, **k): b = io.BytesIO(); Image.fromarray((clamp(a) * 255 + .5).astype(np.uint8)).save(b, 'WEBP', **k); return b.getvalue()
    ia, ib, ic, id_ = img(A, lossless=True, quality=60, method=4), img(Bm, quality=88, method=5), img(AC, lossless=True, quality=60, method=4), img(BC, quality=88, method=5); say('그림 크기', len(ia), len(ib), len(ic), len(id_))
    # ── GLB: 숫자를 필요한 만큼만 써서 직접 쓴다. 이동량은 여자 ×8 int16, 나머지 ×25 int8
    buf = bytearray(); views, acc, meshes, nodes = [], [], [], []
    def view(b, tgt=None):
        while len(buf) % 4: buf.append(0)
        views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(b), **({'target': tgt} if tgt else {})}); buf.extend(b); return len(views) - 1
    def put(x, ty, ct, norm, tgt=34962, lim=False):
        """VEC3 은 4바이트 자리에 맞춰 한 칸 비워 둔다"""
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[ty]; lo = {'min': x.min(0).tolist(), 'max': x.max(0).tolist()} if lim else {}; q = np.ascontiguousarray(np.pad(x, ((0, 0), (0, 1))) if n == 3 else x); v = view(q.tobytes(), tgt)
        if n == 3: views[v]['byteStride'] = q.shape[1] * q.itemsize
        acc.append({'bufferView': v, 'componentType': ct, 'count': len(x), 'type': ty, **({'normalized': True} if norm else {}), **lo}); return len(acc) - 1
    i16 = lambda x, k=1.: np.round(clamp(x * k, -1, 1) * 32767).astype('<i2'); i8 = lambda x, k=1.: np.round(clamp(x * k, -1, 1) * 127).astype('i1')
    FS = []
    for k, (O, I) in MESH.items():
        assert abs(O['pos']).max() < 1 and abs(O['fem']).max() * 8 < 1 and max(abs(O[q]).max() for q in ('fat', 'gasp', 'old')) * 25 < 1.05, k
        at = dict(POSITION=put(i16(O['pos']), 'VEC3', 5122, True, lim=True), NORMAL=put(i8(O['nor']), 'VEC3', 5120, True), TEXCOORD_0=put(np.round(O['uv'] * 65535).astype('<u2'), 'VEC2', 5123, True), _BONE=put(O['bone'].astype('u1'), 'VEC4', 5121, False), _WGT=put(O['wgt'].astype('u1'), 'VEC4', 5121, True), _SLOT=put(O['slot'].astype('u1'), 'VEC4', 5121, False), _FEM=put(i16(O['fem'], 8), 'VEC3', 5122, True), _NFEM=put(i8(O['nfem'], .5), 'VEC3', 5120, True), _FAT=put(i8(O['fat'], 25), 'VEC3', 5120, True))
        if k == 'c_body':
            for i, n_ in enumerate(FN): d = O['face'][:, i * 3:i * 3 + 3]; FS.append(float(max(abs(d).max(), 1e-9))); at[f'_E{i}'] = put(i8(d / FS[-1]), 'VEC3', 5120, True)      # 모양키마다 가장 큰 이동량을 1 로 맞춰 int8 에 담는다
        if k in ('n_body', 'm_body', 'c_body'): at.update(_GASP=put(i8(O['gasp'], 25), 'VEC3', 5120, True), _OLD=put(i8(O['old'], 25), 'VEC3', 5120, True))
        assert len(O['pos']) < 65536; ix = put(I.ravel().astype('<u2'), 'SCALAR', 5123, False, 34963); meshes.append({'name': k, 'primitives': [{'attributes': at, 'indices': ix, 'material': int(k == 'c_body')}]}); nodes.append({'name': k, 'mesh': len(meshes) - 1})
    im = [{'bufferView': view(b), 'mimeType': 'image/webp', 'name': n} for b, n in ((ia, 'people_a'), (ib, 'people_b'), (ic, 'people_fa'), (id_, 'people_fb'))]
    while len(buf) % 4: buf.append(0)
    js = dict(asset={'version': '2.0', 'generator': 'people.py'}, scene=0, scenes=[{'nodes': list(range(len(nodes)))}], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[{'byteLength': len(buf)}], images=im, textures=[{'extensions': {'EXT_texture_webp': {'source': i}}, 'sampler': 0} for i in (0, 1, 2, 3)], samplers=[{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], extensionsUsed=['EXT_texture_webp', 'KHR_mesh_quantization'], extensionsRequired=['EXT_texture_webp', 'KHR_mesh_quantization'],
              materials=[{'pbrMetallicRoughness': {'baseColorTexture': {'index': i}}, 'normalTexture': {'index': i + 1}} for i in (0, 2)], extras=dict(bones=BN, half=HALF, bind=[np.round(m.T.ravel(), 6).tolist() for m in BIND], parts=PN, shx=SHX, face=dict(keys=FN, scale=[round(x, 6) for x in FS])))
    j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); os.makedirs(os.path.join(ROOT, 'assets'), exist_ok=True)
    out = os.path.join(os.environ.get('CHAR_OUT') or os.path.join(ROOT, 'assets'), 'people.glb'); open(out, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(j) + len(buf)) + struct.pack('<I', len(j)) + b'JSON' + j + struct.pack('<I', len(buf)) + b'BIN\0' + bytes(buf)); say('GLB', round(os.path.getsize(out) / 1e6, 2), 'MB')
    if os.environ.get('CHAR_OUT') and not os.environ.get('CHAR_BLEND'): sys.exit()                                     # CHAR_OUT=폴더 를 주면 GLB 를 거기에 쓰고 원본(.blend)은 건드리지 않는다. CHAR_BLEND=1 이면 원본도 저장
    # ── Blender 원본: 가까이 메시만. 뼈대, 정점 그룹, 모양 키(여자, 체중, 놀람, 노인), 그림을 담는다. 뼈는 절반 뼈까지 모두 월드에 바로 놓는다
    kit.reset(); arm = bpy.data.objects.new('뼈대', bpy.data.armatures.new('뼈대')); bpy.context.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
    yz = lambda p: (p[0], -p[2], p[1])                                                                                 # 게임은 y 가 위, Blender 는 z 가 위
    for n, m in zip(BN, BIND): e = arm.data.edit_bones.new(n); e.head = yz(m[:3, 3]); e.tail = yz(m[:3, 3] + m[:3, 1] * (.05 if n in HALF else .10))
    bpy.ops.object.mode_set(mode='OBJECT'); imgs = []
    for n, a_ in (('people_a', A), ('people_b', Bm)): i = bpy.data.images.new(n, a_.shape[1], a_.shape[0]); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.c_[clamp(a_[::-1]).reshape(-1, 3), np.ones(a_.shape[0] * a_.shape[1])].astype(np.float32).ravel()); i.pack(); imgs.append(i)
    CN = 'SKIN HAIR TOP LOW SHOE SHIRT HAT ITEM PACK TIE GLOVE DARK IRIS LIP WHITE METAL'.split(); VC = ((.55, .32, .22), (.03, .02, .02), (.15, .25, .45), (.05, .07, .12), (.04, .04, .05), (.6, .6, .6), (.4, .1, .1), (.35, .3, .1), (.1, .2, .15), (.4, .05, .08), (.55, .32, .22), (.01, .01, .012), (.05, .03, .02), (.4, .12, .12), (.7, .7, .68), (.4, .4, .42)); mats = []
    for n, c in zip(CN, VC):
        m = bpy.data.materials.new(n); m.use_nodes = True; N, K = m.node_tree.nodes, m.node_tree.links; t = N.new('ShaderNodeTexImage'); t.image = imgs[0]; q = N.new('ShaderNodeSeparateColor'); K.new(t.outputs[0], q.inputs[0]); v = N.new('ShaderNodeVectorMath'); v.operation = 'SCALE'; v.inputs[0].default_value = [x * 1.6 for x in c]; K.new(q.outputs[0], v.inputs[3]); K.new(v.outputs[0], N['Principled BSDF'].inputs['Base Color']); m.diffuse_color = (*c, 1); mats.append(m)
    for k, (O, I) in MESH.items():
        if k[0] != 'n': continue
        P = O['pos']; me = bpy.data.meshes.new(k); me.from_pydata([yz(p) for p in P], [], I.tolist()); o = bpy.data.objects.new(k, me); bpy.context.collection.objects.link(o); [me.materials.append(m) for m in mats]; a_ = O['slot'][:, 0] % 16; me.polygons.foreach_set('material_index', a_[I[:, 0]]); me.polygons.foreach_set('use_smooth', np.ones(len(I), bool)); L = I.ravel(); me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.stack([O['uv'][L, 0], 1 - O['uv'][L, 1]], -1).astype(np.float32).ravel()); G_ = [o.vertex_groups.new(name=n) for n in BN]
        for c in range(4):
            for b_ in range(25):
                for w in np.unique(O['wgt'][O['bone'][:, c] == b_, c]):
                    if w: G_[b_].add(np.where((O['bone'][:, c] == b_) & (O['wgt'][:, c] == w))[0].tolist(), w / 255, 'ADD')
        o.shape_key_add(name='기본')
        for n, q in (('여자', 'fem'), ('체중', 'fat'), ('놀람', 'gasp'), ('노인', 'old')):
            if abs(O[q]).max() > 1e-5: s_ = o.shape_key_add(name=n); s_.data.foreach_set('co', np.array([yz(p) for p in P + O[q]], np.float32).ravel())
        o.parent = arm; o.modifiers.new('뼈대', 'ARMATURE').object = arm; o.hide_set(k not in ('n_body', 'n_shirt', 'n_pants', 'n_shoe', 'n_short'))
    os.makedirs(os.path.join(HERE, 'blend'), exist_ok=True); bpy.context.preferences.filepaths.save_version = 0; bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'blend', 'people.blend'), compress=True); say('원본 저장')
