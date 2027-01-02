"""이야기 장면의 클로즈업에 나오는 배우의 머리와 목:  python tools/char/cast.py asher necros … [--fast]   (strand: 머리카락 결 그림만)
결과: assets/cast/<이름>.glb, assets/mat/strand_m.webp(모두가 나눠 쓰는 결 그림). 게임에서는 src/castHead.js 가 시민 몸(people.glb)의 머리 대신 단다.
좌표는 시민 몸과 같고 머리 관절(0, .5, 0)이 원점이다. 메시 셋: head 살과 눈과 입(뼈 chest, head), brow 눈썹과 속눈썹과 수염, hair 머리카락.
모양키의 이름과 재료는 people.py 의 FKEY 와 같다. grit(악문 이)만 더 있다. 사람마다 다른 값은 castlook.py 의 표에 있다"""
import json, os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE)
import bpy, mh, kit, skin, bake, mats, finish
from kit import *
from mats import mix, rgb, g
from PIL import Image, ImageDraw
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree
FAST = '--fast' in sys.argv; T0 = time.time(); SIZE = 512 if FAST else 1024
say = lambda *a: print(f'[{time.time() - T0:5.1f}s]', *a, flush=True)
lin = lambda h: np.array([(lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)])
srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)

# ───────────────────────── 머리카락 결 그림: 세로로 흐르는 다발 여덟 칸. 0·1 속머리(촘촘하고 어둡다), 2·3 겉머리, 4·5 성긴 다발, 6 잔머리와 눈썹, 7 속눈썹 ─────────────────────────
def strand(path, W=1024, H=512, S=3):
    rng = np.random.default_rng(3); A = Image.new('L', (W * S, H * S), 0); L = Image.new('L', (W * S, H * S), 105); da, dl = ImageDraw.Draw(A), ImageDraw.Draw(L); w = W * S / 8
    for k, (n, sp, conv, e0, e1, wd, v0, v1) in enumerate(((230, .30, .25, .45, 1., 2.1, 84, 156), (205, .30, .40, .42, 1., 2.1, 84, 156), (135, .25, .62, .42, 1., 2., 104, 212), (118, .24, .72, .40, 1., 2., 104, 212), (40, .22, .55, .40, 1., 1.9, 115, 222), (30, .25, .35, .35, 1., 1.9, 115, 222), (13, .24, .30, .45, 1., 1.8, 100, 220), (24, 0, 0, .62, 1., 3.4, 26, 58))):
        for i in range(n):
            if k == 7: x0 = (i + .5) / n - .5 + rng.normal(0, .006); x1 = x0 + rng.normal(0, .020) + .02
            else: x0 = float(clamp(rng.normal(0, sp), -.47, .47)); x1 = x0 * (1 - conv) + rng.normal(0, .045)
            e = rng.uniform(e0, e1) * (1 if k > 5 else 1 - 1.15 * abs(x0) ** 1.35); t = np.linspace(0 if k > 5 else rng.uniform(0, .10 + .25 * abs(x0)) * (e > .3), e, 30); x = np.clip((k + .5 + (x0 + (x1 - x0) * t ** 1.5 + .016 * sin(t * 6 + i * 1.7) * t) * .96) * w, k * w + 2 * S, (k + 1) * w - 2 * S); v = int(rng.uniform(v0, v1)); fw = wd * S * rng.uniform(.7, 1.15)
            for j in range(29): q = max(1, int(round(fw * (1 - .88 * (t[j] / e) ** 1.6)))); p = [x[j], t[j] * H * S, x[j + 1], t[j + 1] * H * S]; da.line(p, 255, q); dl.line(p, int(v * (.72 + .28 * ss(0, .40, t[j]))), q + S)
    f = lambda im: np.asarray(im.resize((W, H), Image.LANCZOS)); im = Image.fromarray(np.dstack([f(L)] * 3 + [f(A)])); os.makedirs(os.path.dirname(path), exist_ok=True); im.save(path, quality=84, alpha_quality=80, method=6, exact=True); say('결 그림', os.path.getsize(path) // 1024, 'KB')

# ───────────────────────── 인체 ─────────────────────────
def collar(fem):
    """시민 몸(people.glb)의 가장 가까운 머리 부품: 게임 안에서 옷이 맞춰 입는 목과 어깨다. fem 은 여자 몸을 섞는 세기(cast.js 의 bust)"""
    b = open(os.path.join(ROOT, 'assets/people.glb'), 'rb').read(); n = int.from_bytes(b[12:16], 'little'); j = json.loads(b[20:20 + n]); B = b[28 + n:]; p = next(m for m in j['meshes'] if m['name'] == 'c_body')['primitives'][0]
    def acc(i, T, k): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; st = v.get('byteStride', np.dtype(T).itemsize * k); o = v.get('byteOffset', 0) + a.get('byteOffset', 0); return np.stack([np.frombuffer(B, T, 1, o + st * q + np.dtype(T).itemsize * c)[0] for q in range(a['count']) for c in range(k)]).reshape(-1, k)
    at = p['attributes']; ix = j['accessors'][p['indices']]; return acc(at['POSITION'], '<i2', 3) / 32767 + acc(at['_FEM'], '<i2', 3) / 32767 * .125 * fem, acc(p['indices'], {5123: '<u2', 5125: '<u4'}[ix['componentType']], 1).reshape(-1, 3).astype(int)
class Bust:
    """머리 둘레만 재는 인체. 목 아래는 시민 몸과 같은 체형(body), 얼굴은 heads [(체형과 얼굴 값, 세기)] 를 머리통에 맞춰 얹는다. 여자는 people.py 처럼 목을 3cm 짧게 한 여자 몸을 fem 만큼 섞는다"""
    def __init__(s, body, lady, heads, fem=0., hat=None, sink=.0015):
        s.H = H = mh.human(body, 1.); s.V = V = H['V']; FG = H['FG']; w = lambda n: H['W'][:, H['ix'][n]]; k = w('head') + .5 * w('neck'); s.W = np.stack([1 - k, k], 1)
        if fem: V += (mh.human(lady, 1.)['V'] - [0, .030, 0] * k[:, None] - V) * fem
        top = np.where((V[:13380, 1] > .690) & (k[:13380] > .99))[0]
        for q, a in heads: X = mh.human(q, 1.)['V']; c0, c1 = X[top].mean(0), V[top].mean(0); X = (X - c0) * np.linalg.norm(V[top] - c1) / np.linalg.norm(X[top] - c0) + c1; V += (X - V) * (a * ss(.15, .85, k))[:, None]
        t = bvh(*collar(fem))                                                                                       # 목 아래는 시민 몸의 살에 붙인다. 옷깃이 그 몸에 맞춰 재단돼 있다
        for i in np.nonzero((V[:13380, 1] < .505) & (V[:13380, 1] > .36) & (abs(V[:13380, 0]) < .17))[0]: h = t.find_nearest(Vector(V[i])); V[i] = lerp(V[i], np.array(h[0]) - np.array(h[1]) * max(sink, lerp(.0015, .0060, ss(.070, .100, abs(V[i, 0])))), ss(.505, .465, V[i, 1]))
        s.faces = [i for i, q in enumerate(FG) if q == 'body']; s.T = tri([H['F'][i] for i in s.faces]); s.N = normals(V, s.T); s.tree = bvh(V, s.T); s.eye = s.group('helper-l-eye').mean(0)
        s.lip = np.zeros(len(V))
        for t in ('mouth/mouth-upperlip-volume-incr', 'mouth/mouth-lowerlip-volume-incr'): i, d = mh.target(t); m = np.linalg.norm(d, axis=1); s.lip[i] = np.maximum(s.lip[i], ss(.25, .6, m / m.max()))
        if hat:                                                                                                     # 모자 밑의 살은 안으로 물려 띠와 챙 사이로 비치지 않게 한다
            k = ss(hat, hat + .007, V[:13380, 1]); o = V[:13380] - [0, 0, .035]; o[:, 1] = 0; V[:13380] -= unit(o) * (.011 * k)[:, None]; V[:13380, 1] -= .006 * k
        q = V[s.lip > .5]; s.mouth = np.array([0, q[:, 1].mean(), q[:, 2].max()]); s.corner = q[q[:, 0].argmax()]; mid = np.where(abs(V[:13380, 0]) < .006)[0]; at = lambda a, z: (lambda j: V[j[V[j, 2].argmax()]])(mid[(V[mid, 1] > a) & (V[mid, 1] < z)])
        s.nose = at(s.mouth[1] + .010, s.eye[1] - .008); s.chin = at(s.mouth[1] - .055, s.mouth[1] - .024); i, d = mh.target('nose/nose-nostrils-width-incr'); d = np.linalg.norm(d, axis=1); j = i[d > d.max() * .6]; s.wing = V[j[V[j, 0] > 0]].mean(0)
    def group(s, n): return s.V[np.unique(np.concatenate([s.H['F'][i] for i, q in enumerate(s.H['FG']) if q == n]))]
    def front(s, x, y): h = s.tree.ray_cast(Vector((x, y, .4)), Vector((0, 0, -1))); return (np.array(h[0]), np.array(h[1])) if h[0] is not None else (np.array([x, y, .03]), np.array([1., 0, 0]))
class Skull:
    """머리통 지도: 가운데에서 본 방향 d → 살까지의 거리. 귀는 빼고 잰다"""
    def __init__(s, b, na=144, nt=104, t1=2.75):
        s.c = np.array([0, b.eye[1] + .0156, .035]); s.na, s.nt, s.t1 = na, nt, t1; ear = np.zeros(len(b.V), bool); lobe = ear.copy()
        for S in 'lr': i, d = mh.target(f'ears/{S}-ear-scale-incr'); ear[i[np.linalg.norm(d, axis=1) > 1e-4]] = True; i, d = mh.target(f'ears/{S}-ear-trans-backward'); d = np.linalg.norm(d, axis=1); lobe[i[d > .5 * d.max()]] = True
        ear[b.T[ear[b.T].any(1)]] = True; s.ears = bvh(b.V, b.T[lobe[b.T].all(1)])                      # 귓바퀴의 뿌리까지 뺀다. ears 는 귀만의 겉면
        t = bvh(b.V, b.T); ear = ear[b.T].any(1); r = np.full((nt, na), np.nan)
        for j in range(nt):
            for i in range(na):
                d = s.dir(i / na * 2 * pi, j / (nt - 1) * t1); h = t.ray_cast(Vector(s.c + d * .4), Vector(-d), .4); q = .4 - h[3] if h[0] is not None else 0
                if h[0] is not None and ear[h[2]]: q = t.ray_cast(Vector(s.c), Vector(d), .3)[3] or 0                       # 귓바퀴는 안쪽에서 쏘아 머리 옆벽을 잰다
                if q > .055: r[j, i] = q
        x = np.arange(na)
        for j in range(nt): m = np.isnan(r[j]); r[j] = np.interp(x, x[~m], r[j][~m], period=na) if (~m).any() else r[j - 1]
        r = blur(r, 2., 1.6); j = int(1.95 / t1 * nt); r[j:] = np.minimum(r[j:], r[j]); s.r = r                                     # 목덜미 아래에서는 어깨 쪽으로 벌어지지 않는다
    def dir(s, a, t): return np.stack(np.broadcast_arrays(sin(a) * sin(t), cos(t), cos(a) * sin(t)), -1)
    def rad(s, d):
        a = np.arctan2(d[..., 0], d[..., 2]) / (2 * pi) * s.na % s.na; y = np.arccos(clamp(d[..., 1], -1, 1)) / s.t1 * (s.nt - 1); i = np.floor(a).astype(int) % s.na; j = np.minimum(np.floor(y).astype(int), s.nt - 2); fa, fy = a - np.floor(a), clamp(y - j); k = (i + 1) % s.na; R = s.r
        return (R[j, i] * (1 - fa) + R[j, k] * fa) * (1 - fy) + (R[j + 1, i] * (1 - fa) + R[j + 1, k] * fa) * fy
    def __call__(s, d, o=0.): return s.c + d * (s.rad(d) + o)[..., None]
LINE = [0, .55, .95, 1.35, 1.6, 2.1, pi], [.708, .712, .690, .640, .640, .605, .570]                                    # 머리선: 둘레 각 atan2(|x|, z - .03) → 높이(애셔의 눈 높이 기준)
AT = lambda b, P: P - [0, b.eye[1], b.eye[2]] + [0, .6394, .1219]                                                     # 애셔의 눈에 맞춘 자리
ring = lambda P: np.arctan2(abs(P[..., 0]), P[..., 2] - .03)

# ───────────────────────── 얼굴 부품 ─────────────────────────
def cards(P, N, w, col, flip=None, v0=.01, v1=.985, tip=.55):
    """납작한 띠 여러 장. P (m, n, 3) 길, N (m, n, 3) 바깥, w (m,) 너비, col (m,) 결 그림의 칸. 돌려주는 값 V F uv N"""
    m, n = P.shape[:2]; T = unit(np.gradient(P, axis=1)); S = unit(np.cross(T, N)); t = np.linspace(0, 1, n); hw = (w[:, None] * (1 - tip * t ** 2) / 2)[..., None]; V = np.stack([P - S * hw, P + S * hw], 2).reshape(-1, 3); u = np.stack([(col + .03) / 8, (col + .97) / 8], -1)
    if flip is not None: u[flip] = u[flip][:, ::-1]
    uv = np.stack([np.repeat(u[:, None], n, 1), np.broadcast_to(lerp(v0, v1, t)[None, :, None], (m, n, 2))], -1).reshape(-1, 2); f = grid(n, 2); g0 = np.cross(V[f[0, 1]] - V[f[0, 0]], V[f[0, 2]] - V[f[0, 0]]) @ N[0, 0]; f = f[:, ::-1] if g0 < 0 else f
    return V, (f[None] + (np.arange(m) * 2 * n)[:, None, None]).reshape(-1, 3), uv, np.repeat(N[:, :, None], 2, 2).reshape(-1, 3)
def pile(L):
    o = np.cumsum([0] + [len(q[0]) for q in L]); return [np.concatenate([q[0] for q in L]), np.concatenate([q[1] + k for q, k in zip(L, o)]), np.concatenate([q[2] for q in L]), np.concatenate([q[3] for q in L])]
def browmid(b, A, x): q = A['browline']; x = x * .0292 / b.eye[0]; return b.eye[1] + q[0] + q[1] * ss(.012, .036, x) - q[2] * ss(.036, .060, x)
def brows(b, A, rng):
    """눈썹: 살 위에 심은 짧은 털. 안쪽은 위로 서고 바깥으로 갈수록 눕는다"""
    out = []; n, th = A['brows'], A['browth']
    for s_ in (1, -1):
        for i in range(n):
            x = lerp(A['browx'][0], A['browx'][1], (i + rng.random()) / n) * b.eye[0] / .0292; y = browmid(b, A, x) + rng.uniform(-.85, .75) * th * lerp(1, .45, ss(.034, .060, x)); an = lerp(.95, .02, ss(.008, .032, x)) + rng.normal(0, .12) - (.25 if y > browmid(b, A, x) else -.1); L = lerp(.0085, .0125, ss(.01, .04, x)) * rng.uniform(.8, 1.15); P, Q = [], []; p, q = b.front(s_ * x, y); d = np.array([s_ * cos(an), sin(an), 0]); d = unit(d - q * (d @ q))
            for t, o in ((0, .0001), (.5, .0013), (1, .0014)): z = b.tree.find_nearest(Vector(p + (d - [0, .12 * t, 0]) * L * t)); P.append(np.array(z[0]) + np.array(z[1]) * o); Q.append(np.array(z[1]))
            out.append((np.array(P), np.array(Q)))
    P, Q = (np.stack([o[k] for o in out]) for k in (0, 1)); m = len(P); return cards(P, Q, rng.uniform(.0038, .0054, m), np.full(m, 6), rng.random(m) < .5, tip=.2), P[:, 0]
def lashes(b, A):
    """속눈썹: 인체에 딸린 보조 메시(눈꺼풀을 따라 움직인다). 그림 자리는 눈꺼풀 선을 따라 잰 길이와 뿌리에서 잰 길이"""
    out = []; src = []; H = b.H
    for S in 'lr':
        for k, ln in ((2, A['lash'][0]), (1, A['lash'][1])):
            if not ln: continue
            fs = [i for i, q in enumerate(H['FG']) if q == f'helper-{S}-eyelashes-{k}']; vs = np.unique(np.concatenate([H['F'][i] for i in fs])); uv = np.zeros((len(H['V']), 2))
            for i in fs: uv[H['F'][i]] = H['vt'][H['FT'][i]]
            c = b.eye * [1 if S == 'l' else -1, 1, 1]; U = uv[vs]; U = (U - U.min(0)) / np.ptp(U, axis=0); r = np.linalg.norm(b.V[vs] - c, axis=1); ax = int(abs(np.corrcoef(U[:, 1], r)[0, 1]) > abs(np.corrcoef(U[:, 0], r)[0, 1])); v = U[:, ax]; v = v if np.corrcoef(v, r)[0, 1] > 0 else 1 - v; u = U[:, 1 - ax]; V = b.V[vs].copy(); root = v < .08
            for i in range(len(vs)): j = np.where(root)[0]; q = V[j[abs(u[j] - u[i]).argmin()]]; V[i] = q + (b.V[vs[i]] - q) * ln                                # 길이: 뿌리 쪽으로 줄인다
            ix = {x: i for i, x in enumerate(vs)}; F = np.array([[ix[x] for x in f] for f in tri([H['F'][i] for i in fs])]); N = unit(V - c); out.append((V, F, np.stack([(7 + .02 + .96 * u) / 8, .02 + .95 * v], -1), N)); src.append(vs)
    return out, np.concatenate(src)
def beard(b, A, rng):
    """기른 수염: 턱과 볼의 살 위에 고르게 심어 살을 타고 아래로 흐르는 띠. 볼에서는 짧고 턱 끝에서 길다"""
    q = A['beard']; C = b.V[b.T].mean(1); X = b.V[b.T]; ar = np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1) * jaw(b, C) * whisker(b, C); i = rng.choice(len(ar), q['n'] * 6, p=ar / ar.sum()); u, v = rng.random((2, len(i))); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; P = X[i, 0] + (X[i, 1] - X[i, 0]) * u[:, None] + (X[i, 2] - X[i, 0]) * v[:, None]; out = []; keep = []; gap = np.sqrt(ar.sum() / 2 / q['n']) * .74
    for p in P:
        if len(keep) < q['n'] and (not keep or (np.linalg.norm(np.array(keep) - p, axis=1) > gap).all()): keep.append(p)
    for p in keep:
        N = np.array(b.tree.find_nearest(Vector(p))[1]); x = p[0]; up = p[1] > b.mouth[1] + .003 and abs(x) < .034; end = ss(.050, .012, abs(x)) * ss(b.mouth[1], b.chin[1], p[1]); L = (q['lip'] if up else lerp(q['len'] * .42, q['len'], end)) * rng.uniform(.75, 1.15); d = unit(np.array([x * (14 if up else 2), -1., .30 * end]) + rng.normal(0, .16, 3)); R = [p + N * .0004]
        for k in range(2): w = R[-1] + unit(d - N * (d @ N) * (.9 - .5 * end)) * L / 2; h = b.tree.find_nearest(Vector(w)); g_ = np.array(h[0]); n_ = np.array(h[1]); o = (w - g_) @ n_; lo = [.0016, .0026][k] * (1 + 1.6 * end); R.append(w if o > lo else w + n_ * (lo - o))
        out.append((np.array(R), np.repeat(unit(N + [0, .25, 0])[None], 3, 0)))
    P, Q = (np.stack([o[k] for o in out]) for k in (0, 1)); m = len(P); L = np.linalg.norm(P[:, -1] - P[:, 0], axis=1); return cards(P, Q, rng.uniform(.013, .019, m) * lerp(.80, 1, ss(.008, .022, L)), rng.choice([4, 5, 5, 6], m).astype(float), rng.random(m) < .5, tip=.10), P[:, 0]
def jaw(b, P):
    """턱과 볼만 1, 턱 밑의 목과 귀는 0"""
    x = abs(P[..., 0]); ear = np.zeros(len(P))
    for i in np.nonzero((x > .045) & (P[..., 2] < .055) & (P[..., 1] > b.mouth[1] - .030))[0]: d = b.S.ears.find_nearest(Vector(P[i]), .006)[3]; ear[i] = 0 if d is None else ss(.0042, .0012, d)
    return (1 - ear) * ss(-.004, .006, P[..., 2] - np.interp(x, [0, .03, .055, .075], [.085, .070, .034, .012])) * ss(-.014, -.004, P[..., 1] - b.chin[1] - .42 * np.maximum(x - .030, 0))
def whisker(b, P):
    """수염이 나는 자리(0~1): 구레나룻에서 입가로 내려오는 선 아래, 목 위"""
    x, y = abs(P[..., 0]), P[..., 1]; my, ny, ey, cy = b.mouth[1], b.wing[1], b.eye[1], b.chin[1]; top = np.interp(x, [0, .010, .024, .036, .055, .072], [ny - .009, ny - .009, my + .009, my + .006, my + .022, ey - .010]); return ss(-.004, .006, top - y) * ss(cy - .034, cy - .012, y + .25 * np.maximum(x - .03, 0))

# ───────────────────────── 살결 ─────────────────────────
def crease(P, b, pts, w, fade=.28):
    """얼굴 위에 그은 주름 하나: 점들(x, y)을 살 위에 얹고 텍셀에서 그 선까지의 거리로 골과 옆 두둑을 낸다"""
    Q = np.array([b.front(x, y)[0] for x, y in spline(np.array(pts, float), np.linspace(0, 1, 14))]); k = np.zeros(len(P)); r = k.copy(); m = np.where(((P > Q.min(0) - 5 * w - .002) & (P < Q.max(0) + 5 * w + .002)).all(1))[0]
    if not len(m): return k, r
    X = P[m]; best = np.full(len(m), 9.); at = best.copy()
    for i in range(13): a, d = Q[i], Q[i + 1] - Q[i]; t = clamp((X - a) @ d / max(d @ d, 1e-12)); q = np.linalg.norm(X - a - t[:, None] * d, axis=1); s_ = q < best; best[s_] = q[s_]; at[s_] = (i + t[s_]) / 13
    f = ss(0, fade, at) * ss(1, 1 - fade, at); k[m] = np.exp(-(best / w) ** 2) * f; r[m] = np.exp(-((best - 2.3 * w) / (1.3 * w)) ** 2) * f; return k, r
def folds(b, A):
    """주름의 자리: (점들, 너비, 깊이(m), 나이에 얼마나 따르는가)"""
    o, e, m, cr, w, ch = A['old'], b.eye, b.mouth, b.corner, b.wing, b.chin; by = e[1] + .019; rng = np.random.default_rng(5); L = []
    for i in range(5): y = by + .014 + i * .0088; j = rng.normal(0, .0012, 4); L.append(([(-.004, y + j[0]), (.018, y + .0015 + j[1]), (.038, y + .0005 + j[2]), (lerp(.048, .058, rng.random()), y - .004 + j[3])], .0011, .00058 * o * [1, .9, 1, .8, .5][i], 1))
    L.append(([(.0062, by - .006), (.0078, by + .004), (.0070, by + .015)], .0011, .00003 + .0008 * o, 1)); ox, oy = e[0] + .0175, e[1] - .0015
    for a, l in ((.55, .015), (.18, .020), (-.16, .021), (-.50, .018)): L.append(([(ox + .002 * cos(a), oy + .002 * sin(a)), (ox + l * .5 * cos(a), oy + l * .5 * sin(a) - .0006), (ox + l * cos(a), oy + l * sin(a) - .0025)], .0009, .00050 * o, 1))
    L.append(([(e[0] - .0155, e[1] - .0065), (e[0] - .006, e[1] - .0135), (e[0] + .006, e[1] - .0142), (e[0] + .0165, e[1] - .0085)], .0013, .00006 + .0007 * o, 1)); L.append(([(e[0] - .0165, e[1] - .0110), (e[0] - .005, e[1] - .0215), (e[0] + .008, e[1] - .0240), (e[0] + .021, e[1] - .0180)], .0024, .00006 + .0011 * o, 1))
    L.append(([(w[0] + .0035, w[1] + .006), (lerp(w[0], cr[0], .6) + .009, lerp(w[1], m[1], .45)), (cr[0] + .0100, m[1] + .003), (cr[0] + .0105, m[1] - .010)], .0026, .00010 + .0016 * o, 1)); L.append(([(cr[0] + .0015, m[1] - .002), (cr[0] + .0045, m[1] - .012), (cr[0] + .0030, m[1] - .026)], .0016, .00004 + .0010 * o, 1))
    L.append(([(-.004, m[1] - .0155), (.010, m[1] - .0150), (.018, m[1] - .0125)], .0020, .0003 + .0003 * o, 1))
    if o > .5: L += [([(.060, e[1] - .030), (.057, m[1] + .010), (.050, m[1] - .012), (.044, m[1] - .028)], .0019, .0008 * (o - .4), 1), ([(.050, e[1] - .034), (.049, m[1] + .012), (.043, m[1] - .004)], .0014, .0006 * (o - .4), 1)]
    for i in range(3): y = ch[1] - .040 - [0, .013, .031][i]; j = rng.normal(0, .0015, 3); L.append(([(-.004, y + j[0]), (.018, y + .003 + j[1]), (.036, y + .012 + j[2])], .0017, [.0001, .00016, .0001][i] + [.0005, .0008, .0004][i] * o, 1))
    return L
def flesh(c, b, A):
    """살빛, 거칠기, 높이. 자리는 이 얼굴의 눈, 코, 입에서 잰다"""
    P = c['P']; ao = c['ao']; X = P.copy(); X[:, 0] = abs(X[:, 0]); e, m, w, ns, ch = b.eye, b.mouth, b.wing, b.nose, b.chin; tone = np.array(A['tone']); o = A['old']; fem = A['fem'] > 0; z0 = np.zeros(len(P)); n0 = fbm(P, 16, 3, 2); n1 = fbm(P, 48, 4, 1); n2 = fbm(P, 300, 3, 4); n3 = fbm(P, 1000, 2, 6); blob = lambda p, r: np.exp(-(((X - p) / r) ** 2).sum(-1)); T = lambda *k: tone * rgb(*k)
    col = tone * (.90 + .20 * n1)[:, None]; col = mix(col, T(1.05, 1.0, .84), clamp(.55 * ss(.35, .7, n0) * (1 - .4 * o)))
    red = .62 * blob(ns, [.016, .016, .02]) + .45 * blob([w[0], w[1], w[2]], [.010, .010, .02]) + .42 * blob([.050, w[1] + .003, .110], [.022, .020, .04]) + .60 * blob([.080, e[1] - .012, .028], [.018, .038, .03]) + .25 * blob(ch, [.022, .016, .03]); red = red * (.75 + .5 * n1) + .12 * (n0 - .5); col = mix(col, T(1.08, .66, .66), clamp(red * A['blush']))
    yb = e[1] + .019; col = mix(col, T(.80, .66, .70), clamp(.75 * A['ring'] * (blob([e[0], e[1] - .004, e[2] + .012], [.021, .015, .03]) + .55 * blob([e[0] - .012, e[1] - .004, e[2] + .004], [.009, .012, .03]))))     # 눈구멍
    r = np.linalg.norm(X - e, axis=1); lid = ss(.0184, .0162, r); col = mix(col, T(.72, .40, .40), clamp(lid * .8)); rim_ = g(r, .0166, .0011) * ss(-.004, .002, X[:, 1] - e[1]); col = mix(col, rgb(.030, .018, .016), clamp(rim_ * A['liner']))                                   # 눈꺼풀 가장자리
    lip = np.maximum(c['lip'], ss(b.corner[0] + .001, b.corner[0] - .004, X[:, 0]) * ss(.0090, .0060, abs(P[:, 1] - m[1])) * (P[:, 2] > m[2] - .045)); nl = noise(X * [520, 70, 90], 1, 3); inner = ss(.0045, .0005, abs(P[:, 1] - m[1])); lc = np.array(A['lip']) * 1.35; col = mix(col, lc * (.86 + .30 * nl)[:, None], lip * .88); col = mix(col, lc * .42, clamp(lip * inner * .55))
    # 주름
    h = z0.copy(); Xw = X + .0011 * (np.stack([noise(P, 150, 21), noise(P, 150, 22), noise(P, 150, 23)], -1) - .5)
    for pts, wd, d, _ in folds(b, A):
        if d < 1e-5: continue
        k, rd = crease(Xw, b, pts, wd); h += d * (.42 * rd - k); q = clamp(d / .0011, 0, 1.2); col = col * (1 - rgb(.34, .44, .44) * (k * q)[:, None])
    if o > .3: up = np.exp(-((X[:, 1] - m[1] - .0115) / .0062) ** 2) * ss(.022, .015, X[:, 0]) * (1 - lip) * (P[:, 2] > .08); q = ss(.55, .85, .5 + .5 * sin(X[:, 0] * 2 * pi / .0034 + 2 * noise(P, 90))) * up * (o - .3); h -= .0004 * q; col = col * (1 - .22 * q)[:, None]; h += .0011 * o * (fbm(X * [1, .7, 1], 110, 3, 31) - .5) + .0006 * o * (1 - abs(2 * fbm(P, 210, 2, 35) - 1))
    spot = ss(.66, .80, fbm(P, 105, 3, 44)) * ss(.40, .62, fbm(P, 21, 2, 45)) * ss(.45, .9, o) * (1 - lip); col = mix(col, T(.70, .52, .42), clamp(spot * .48)); mole = z0.copy()
    for p in np.random.default_rng(A.get('seed', 11) + 90).uniform([-.060, ch[1] + .004], [.060, e[1] - .014], (A['moles'], 2)): q, _ = b.front(*p); mole = np.maximum(mole, ss(1.25, .6, np.linalg.norm(P - q, axis=1) / (.00060 + .0000035 * (p[0] * 1e4 % 100))))
    col = mix(col, rgb(.095, .042, .028), clamp(mole * .75)); h += .00018 * mole; vein = ss(.93, .99, 1 - abs(2 * fbm(P, 150, 3, 71) - 1)) * clamp(1.2 * red); col = mix(col, T(1.0, .42, .40), clamp(vein * (.10 + .35 * o)))
    fr = ss(.70, .82, noise(P, 430, 11)) * ss(.35, .6, n0) * blob([.030, w[1] + .010, .125], [.045, .024, .05]); col = mix(col, T(.72, .46, .36), clamp(fr * A['freck']))
    # 수염 자국
    sb = whisker(b, P) * (1 - lip) * ss(-.02, .05, P[:, 2]) * A['stubble']; dot = ss(.52, .80, noise(P, 2100, 3)) * ss(.15, .6, noise(P, 420, 8) + .25); hc = np.array(A['hair']); col = mix(col, tone * rgb(.62, .60, .64) + .06 * hc, clamp(sb * .34 * (.7 + .6 * n1))); col = mix(col, hc * .9 + .008, clamp(sb * dot * .42)); h += .00010 * sb * dot
    if A.get('beard'): wb = whisker(b, P) * jaw(b, P) * (1 - lip); col = mix(col, hc * (.75 + .9 * noise(P * [1100, 160, 1100], 1, 19))[:, None] + .003, clamp(wb * .9)); ao = lerp(ao, 1, .6 * wb)          # 기른 수염 밑은 털빛으로 메운다
    # 눈썹: 카드 밑에 옅게 깔리는 털
    x = X[:, 0]; dy = P[:, 1] - browmid(b, A, x); an = lerp(1.15, .10, ss(.010, .040, x)) * np.where(dy > .001, .8, 1.); wd = A['browth'] * ss(A['browx'][0] - .004, A['browx'][0] + .010, x) * lerp(1, .42, ss(.034, .060, x)) + 2e-4; den = ss(1.25, .25, abs(dy) / wd) * ss(A['browx'][0] - .002, A['browx'][0] + .006, x) * ss(A['browx'][1] + .003, A['browx'][1] - .008, x) * ss(e[2] - .038, e[2] - .026, P[:, 2]); st = noise(np.stack([(-sin(an) * x + cos(an) * dy) * 1150, (cos(an) * x + sin(an) * dy) * 110, 0 * x], -1), 1, 7); br = ss(.34, .66, st * .7 + den * .6) * den ** .7; bc = np.array(A['browc']); col = mix(col, bc * 1.1, clamp(br * A['browp']))
    # 두피: 머리선에서 올올이 옅어진다
    Q = AT(b, P); a_ = ring(Q); hl = ss(-.012, .016, Q[:, 1] - np.interp(a_, *A['line']) + (noise(P * [900, 60, 900], 1, 5) - .5) * .024 + (noise(P, 60, 6) - .5) * .008); col = mix(col, hc * (.85 + 1.0 * noise(P * [1400, 90, 1400], 1, 9))[:, None] + .002, clamp(hl * A['scalp'])); ao = lerp(ao, 1, .7 * hl)
    # 잔결: 모공과 살결의 마름모
    pore = ss(.62, .84, noise(P, 900, 5)); big = ss(.60, .86, noise(P, 560, 15)) * clamp(blob([.022, w[1] + .004, .135], [.024, .022, .04]) + .8 * blob(ns, [.014, .016, .03]) + .4 * blob([0, yb + .03, .13], [.04, .02, .05])); h += -.00006 * pore - .00013 * big * (.6 + .6 * (not fem)) + .00005 * (n3 - .5) + .00020 * (n1 - .5) + .00016 * br - .00022 * lip * ss(.35, .7, nl) * 1.2 + .0002 * hl * noise(P * [1, .2, 1], 900)
    col = col * (1 - .10 * big - .05 * pore)[:, None]; oil = blob(ns, [.018, .035, .03]) + .7 * blob([0, yb + .030, .140], [.045, .022, .05]) + .4 * blob([.044, w[1] + .012, .118], [.018, .012, .04]); rough = .55 - .12 * clamp(oil) + .12 * (n2 - .5) + .06 * o - .17 * lip + .25 * hl + .08 * sb
    if A['brim']: col = col * (1 - A['brim'] * ss(w[1] + .002, e[1] + .022, P[:, 1]) * ss(.0, .05, P[:, 2]))[:, None]                                                                              # 모자챙의 그늘
    col = col * (.58 + .42 * ss(.05, .8, ao))[:, None]; return dict(col=np.maximum(col, 0), rough=rough, metal=z0, h=h)

def eyeball(c, b, A):
    """눈알: 흰자는 구석으로 갈수록 어둡고 붉다. 홍채는 결과 어두운 테, 윗눈꺼풀이 드리우는 그늘"""
    a, t, P = c['ang'], c['tha'], c['P']; R = .405; pu = .150; o = A['old']; k = clamp(a / R); N_ = lambda f, s_, q=0.: noise(np.stack([cos(t) * f + q, sin(t) * f, a * s_], -1), 1)
    wh = mix(rgb(.60, .555, .52) * (1 - .06 * o) + 0 * P, rgb(.46, .30, .24), ss(.62, 1.05, a) * .8); v = ss(.80, .97, 1 - abs(2 * fbm(np.stack([cos(t) * 5 + a * 3, sin(t) * 5 - a * 2, a * 5], -1), 1, 3, 4) - 1)) * ss(.50, .95, a); wh = mix(wh, rgb(.48, .11, .09), v * (.22 + .20 * o))
    fib = .55 * N_(26, 2.5) + .45 * N_(60, 4, 9.); ir = np.asarray(A['iris']) * (.34 + 1.05 * fib + .55 * ss(.80, .45, k) * N_(12, 3, 5.))[:, None]; ir = mix(ir, np.asarray(A['iris']) * .16, ss(.74, .98, k) * .92); ir = mix(ir, np.asarray(A['iris']) * 1.9 * rgb(1.1, .9, .7), g(k, pu / R * 1.35, .10) * .35)
    col = mix(ir, wh, ss(R * .95, R * 1.07, a)); col = mix(rgb(.0035, .003, .003) + 0 * P, col, ss(pu * .88, pu * 1.10, a)); sh = (1 - .45 * ss(.0010, .0095, P[:, 1] - b.eye[1])) * (1 - .25 * ss(-.0055, -.0100, P[:, 1] - b.eye[1]))
    return dict(col=col * (sh * A['eyew'])[:, None], rough=np.full(a.shape, .07), metal=0 * a, h=0 * a)

# ───────────────────────── 머리카락 ─────────────────────────
tan_ = lambda v, d: unit(v - np.sum(v * d, -1, keepdims=True) * d)
def scatter(b, S, A, gap, rng, drop=0., top=None, mask=None):
    """머리선 안쪽에 고르게 흩은 뿌리(방향). drop 만큼 머리선 밖까지"""
    out = []; n = 30000; z = rng.uniform(-.75, 1, n); a = rng.uniform(-pi, pi, n); d = np.stack([np.sqrt(1 - z * z) * sin(a), z, np.sqrt(1 - z * z) * cos(a)], -1); Q = AT(b, S(d)); k = Q[:, 1] > np.interp(ring(Q), *A['line']) - drop
    if top is not None: k &= Q[:, 1] < top
    if mask is not None: k &= mask(d, Q)
    for p in d[k]:
        if not out or (((np.array(out) - p) ** 2).sum(1) > gap * gap).all(): out.append(p)
    return np.array(out)
def grow(S, R, L, flow, lift, n, rng, wob=.25, fall=1.62):
    """뿌리 R 에서 flow 를 따라 머리통을 타고 눕는 길. lift(지금 방향, 지난 비율) 은 살에서 띄우는 두께. fall(정수리에서 잰 각) 아래에서는 곧게 떨어지되 살을 파고들지 않는다"""
    p = S(R, lift(R, 0.)); out = [p]; c = rng.normal(0, 1, len(R)); f0 = 2.6 * (noise(R, 5.5, 6) - .5)
    for i in range(n):
        d = unit(p - S.c); f = flow(d, (i + .5) / n, R); q = tan_(f, d); an = wob * (c * .55 + f0) * (1 + .5 * i / n); q = q * cos(an)[:, None] + np.cross(d, q) * sin(an)[:, None]; th = np.arccos(clamp(d[:, 1], -1, 1)); k = ss(fall - .22, fall + .10, th)[:, None]; q = unit(lerp(q, unit(f + np.array([0, -.9, 0])), k)); x = p + q * (L / n)[:, None]; e = unit(x - S.c); rr = np.linalg.norm(x - S.c, axis=1); need = S.rad(e) + lift(e, (i + 1) / n); r = lerp(need, np.maximum(rr, need), k[:, 0]); p = S.c + e * r[:, None]; out.append(p)
    return np.stack(out, 1)
def lay(S, P, w, col, rng, soft=.62, roll=.30, tip=.55, v1=.985):
    d = unit(P - S.c); T = unit(np.gradient(P, axis=1)); N = tan_(d, T); X = np.cross(T, N); r = rng.normal(0, roll, len(P))[:, None, None]; N2 = N * cos(r) + X * sin(r); q = list(cards(P, N2, w, col, rng.random(len(P)) < .5, tip=tip, v1=v1)); q[3] = np.repeat(unit(lerp(N2, np.stack([d[..., 0], np.where(d[..., 1] > 0, .8, .1) * d[..., 1], d[..., 2]], -1), soft))[:, :, None], 2, 2).reshape(-1, 3); return q

from castlook import LOOK, style

# ───────────────────────── 굽기 ─────────────────────────
def slim(p, k, guard=None):
    """삼각형을 k 배로 줄인다. 조각의 가장자리와 guard(인체 정점마다의 세기)가 큰 곳은 그대로 둔다"""
    key, one, inv = np.unique(np.round(p.V * 1e6).astype(int), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); F = inv[p.F]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0]); o = kit.obj('slim', p.V[one], F[ok], None, p.uv[p.F[ok].ravel()])
    E, n = np.unique(np.sort(F[ok][:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1), axis=0, return_counts=True); g_ = np.zeros(len(one)) if guard is None else guard[p.src[one]].copy(); g_[np.unique(E[n == 1])] = 1; vg = o.vertex_groups.new(name='g'); [vg.add([i], float(1 - q), 'REPLACE') for i, q in enumerate(g_)]
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = k; d.vertex_group = 'g'; d.vertex_group_factor = 50; m = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; m.calc_loop_triangles(); X = np.array([v.co for v in m.vertices]); L = np.array([l.vertex_index for l in m.loops]); uv = np.array([q.uv for q in m.uv_layers[0].data]); T = np.array([t.loops for t in m.loop_triangles])
    _, ix, iv = np.unique(np.c_[L, np.round(uv * 1e5).astype(int)], axis=0, return_index=True, return_inverse=True); v = L[ix]; t = KDTree(len(p.V)); [t.insert(q, i) for i, q in enumerate(p.V)]; t.balance(); near = np.array([t.find(q)[1] for q in X])[v]; q = kit.Part(p.name, X[v], iv.ravel()[T], uv[ix], p.mat, p.W[near], p.mod, p.dens, None, {a: z[near] for a, z in p.A.items()}, p.N[near]); bpy.data.objects.remove(o)
    if hasattr(p, 'src'): q.src = p.src[near]
    q.split = getattr(p, 'split', False)                                                                           # 그림에 채울 때 떨어진 조각끼리 따로 놓는다
    return q
def ao(group, size, others):
    img = bpy.data.images.new('ao', size, size, float_buffer=True); m = bpy.data.materials.new('ao'); m.use_nodes = True; nd = m.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = img; m.node_tree.nodes.active = nd
    off = np.cumsum([0] + [len(p.V) for p in group]); px = np.concatenate([p.px for p in group]) / size; px[:, 1] = 1 - px[:, 1]; F = np.concatenate([p.F + o for p, o in zip(group, off)]); t = kit.obj('t', np.concatenate([p.V for p in group]), F, m, px[F.ravel()]); [kit.obj('o', V, F) for V, F in others]
    bpy.context.view_layer.objects.active = t; [o.select_set(o is t) for o in bpy.data.objects]; bpy.ops.object.bake(type='AO', margin=0, use_clear=True); a = np.array(img.pixels[:], np.float32).reshape(size, size, 4)[::-1, :, 0]; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; return a
FKEY = dict(blinkL=[('eye-left-closure', 1)], blinkR=[('eye-right-closure', 1)], frown=[('eyebrows-left-down', 1), ('eyebrows-right-down', 1), ('nose-compression', .5)], up=[('eyebrows-left-up', .8), ('eyebrows-right-up', .8)], sad=[('eyebrows-left-inner-up', 1), ('eyebrows-right-inner-up', 1), ('mouth-depression', .8)], squint=[('eye-left-slit', .8), ('eye-right-slit', .8)],
            smile=[('mouth-corner-puller', 1)], open=[('mouth-open', .8)], wide=[('mouth-retraction', 1)], round=[('mouth-pursing', .9), ('mouth-protusion', .6)], grit=[('mouth-retraction', .8), ('nose-left-elevation', .7), ('nose-right-elevation', .7)])
def make(name):
    A = LOOK[name]; rng = np.random.default_rng(A.get('seed', 11)); b = Bust(A['body'], A['lady'], A['heads'], A['fem'], A.get('hat'), A.get('sink', .0015)); say('정수리', b.V[:13380, 1].max().round(4), '시민', collar(A['fem'])[0][:, 1].max().round(4)); b.S = S = Skull(b); say(name, '눈', b.eye.round(4), '입', b.mouth.round(4), '코끝', b.nose.round(4), '턱', b.chin.round(4))
    # 살: 얼굴 앞쪽은 촘촘하게, 뒤통수와 목과 귀는 성기게 칠한다. 목은 시민 몸(people.py)의 머리 부품과 같은 선에서 자른다
    V = b.V; keep = (V[:, 1] > .425 + .30 * np.maximum(np.hypot(V[:, 0], V[:, 2]) - .075, 0) - .035 * ss(.02, .08, V[:, 2])) & (abs(V[:, 0]) < .125); cn = lambda f: V[f].mean(0); front = lambda f: (lambda c: c[2] > .052 and b.chin[1] - .020 < c[1] < b.eye[1] + .078 and abs(c[0]) < .076)(cn(f))
    skin_ = [skin.cut(b, lambda f: keep[f].all() and front(f), 0, 'skin', 'head', 'face', half=False), skin.cut(b, lambda f: keep[f].all() and not front(f), 0, 'skin', 'head', 'rest', half=False, dens=.42)]; orl = skin.oral(b)
    for v in np.nonzero(orl)[0]: orl[v] *= b.tree.ray_cast(Vector(V[v] + b.N[v] * 6e-4), Vector(b.N[v]), .035)[0] is not None      # 제 법선 쪽이 트였으면 턱 밑의 겉살이다
    for p in skin_:
        p.A['lip'] = b.lip[p.src]; p.A['oral'] = orl[p.src]; I = bake.islands(p); big = max(len(i) for i in I)
        for i in I: p.uv[i] *= 1. if len(i) == big or p is skin_[1] and len(i) > 60 else .30                      # 입 안과 눈구멍 속 조각은 작게 칠한다
    eyes = skin.eyes(b); mouth = skin.mouth(b)
    for p in eyes: a = p.A['ang']; k = np.minimum(a, .62) + np.maximum(a - .62, 0) * .28; p.uv *= (k / np.maximum(a, 1e-6))[:, None]; p.dens = 2.6; p.W = np.tile([0., 1.], (len(p.V), 1))      # 보이는 앞쪽에 그림을 몰아준다
    for p in mouth: p.dens *= 1.1
    mv = np.zeros(len(V))                                                                                          # 표정이 움직이는 살(눈꺼풀, 입술, 콧방울)은 줄이지 않는다
    for L in FKEY.values():
        for t, w_ in L: i, x = mh.target(f'expression/units/caucasian/{t}'); mv[i] = np.maximum(mv[i], np.linalg.norm(x, axis=1) * b.H['s'] * w_)
    for p in eyes: p.F = p.F[(p.A['ang'][p.F] < 1.25).any(1)]                                                       # 눈구멍 속의 뒤쪽은 보이지 않는다
    for p in mouth:                                                                                                # 다문 입술 사이로 이가 비치지 않게 조금 물린다
        if p.name == 'teethL': p.V = p.V + [0, -.0030, -.0022]
        if p.name == 'teethU': p.V = p.V + [0, .0008, -.0010]
    parts = [slim(skin_[0], .80, ss(.0012, .0045, mv)), slim(skin_[1], .30, 0 * mv)] + eyes + [slim(p, .5) if p.name == 'tongue' else p for p in mouth]; say('부품', *(f'{p.name} {len(p.F)}' for p in parts))
    # 눈썹, 속눈썹, 수염 / 머리카락
    fur = []; root = []; q, r = brows(b, A, rng); fur.append(q); root.append(np.repeat(r, 6, 0)); la, ls = lashes(b, A)
    if A.get('beard'): bd, br = beard(b, A, rng); bd = list(bd)
    fur = pile(fur + la); locks = pile(style(name, A, b, S, rng)); say('얼굴', sum(len(p.F) for p in parts), '털', len(fur[1]), '머리카락', len(locks[1]), '삼각형')
    # 그림
    bake.pack(parts, SIZE, 3); pid, c, du = bake.raster(parts, SIZE); mask = pid >= 0; kit.reset(); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 12 if FAST else 40; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .11; full = [p for p in parts if not p.mirror]; eR = [(p.V, p.F) for p in parts if p.mirror]; f2 = lambda a, r: kit.blur(bake.fill(a, mask & (a > 0), 10), r, r, False); a = f2(ao(full, SIZE, eR), .8); q = f2(ao(full, SIZE, eR + [(locks[0], locks[1])]), SIZE / 130) / np.maximum(f2(a, SIZE / 130), .05); c['ao'] = np.where(mask, a * lerp(1, clamp(q), .55), 1);      # 머리카락이 드리우는 그늘은 띠 모양이 남지 않게 번진 것만
    out = {'col': np.zeros((SIZE, SIZE, 3), np.float32), **{k: np.zeros((SIZE, SIZE), np.float32) for k in ('rough', 'metal', 'h')}}
    for mt in ('skin', 'eye', 'teeth', 'tongue'):
        k = np.isin(pid, [i for i, p in enumerate(parts) if p.mat == mt]); t = {n: v[k] for n, v in c.items()}; q = mats.oral(flesh(t, b, A), t) if mt == 'skin' else eyeball(t, b, A) if mt == 'eye' else getattr(mats, mt)(t)
        if mt in ('teeth', 'tongue'): q['col'] = q['col'] * (.34 if mt == 'teeth' else .60); q['rough'] = np.maximum(q['rough'], .55)                            # 입 안은 입술의 그늘 속이다(그림자 그림이 그만큼 곱지 않아 빛이 샌다)
        for n in out: out[n][k] = q[n]
    fl = lambda x: bake.fill(x, mask, 8); amb = clamp(.22 + .78 * c['ao'] ** .9); ey = np.isin(pid, [i for i, p in enumerate(parts) if p.mat == 'eye']); amb = np.where(ey, .55 + .45 * amb, amb); maps = dict(color=srgb(clamp(fl(out['col']))), normal=fl(bake.normal_from_height(out['h'], mask, du).astype(np.float32)), orm=fl(np.stack([amb, clamp(out['rough'], .04, 1), 0 * amb], -1).astype(np.float32))); TX = os.path.join(HERE, 'tex'); os.makedirs(TX, exist_ok=True); tex = {}
    for k, x in maps.items(): im = Image.fromarray((clamp(x) * 255 + .5).astype(np.uint8)); im = im.resize((SIZE // 2,) * 2, Image.LANCZOS) if k == 'orm' else im; tex[k] = os.path.join(TX, f'cast_{name}{"_fast" * FAST}_{k}.png'); im.save(tex[k])
    say('그림')
    # 조립
    kit.reset()
    def image(f, data): i = bpy.data.images.load(f); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; i.pack(); return i
    m = bpy.data.materials.new('skin'); m.use_nodes = True; nt, K = m.node_tree.nodes, m.node_tree.links; B = nt.get('Principled BSDF'); m.use_backface_culling = True
    def im(k, data): n = nt.new('ShaderNodeTexImage'); n.image = image(tex[k], data); return n
    K.new(im('color', 0).outputs[0], B.inputs['Base Color']); s = nt.new('ShaderNodeSeparateColor'); K.new(im('orm', 1).outputs[0], s.inputs[0]); K.new(s.outputs[1], B.inputs['Roughness']); K.new(s.outputs[2], B.inputs['Metallic']); gr = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); gr.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); gr.nodes.new('NodeGroupInput'); q = nt.new('ShaderNodeGroup'); q.node_tree = gr; K.new(s.outputs[0], q.inputs['Occlusion']); n = nt.new('ShaderNodeNormalMap'); K.new(im('normal', 1).outputs[0], n.inputs['Color']); K.new(n.outputs[0], B.inputs['Normal'])
    J = np.array([0, .5, 0]); D = {}
    for kn, L in FKEY.items():
        d = np.zeros((len(V), 3))
        for t, w in L:
            for race in ('caucasian', 'asian'): i, x = mh.target(f'expression/units/{race}/{t}'); d[i] += x * w * .5
        D[kn] = d * b.H['s']
    def mesh(nm, P, F, uv, N, mt, keys=None):
        o = kit.obj(nm, P - J, F, mt, uv[F.ravel()]); o.data.normals_split_custom_set_from_vertices(N.tolist())
        if keys:
            o.shape_key_add(name='Basis')
            for k, d in keys.items(): s = o.shape_key_add(name=k); s.value = 0; s.data.foreach_set('co', (P - J + d).astype(np.float32).ravel())
        return o
    off = np.cumsum([0] + [len(p.V) for p in parts]); P = np.concatenate([p.V for p in parts]); F = np.concatenate([p.F + o for p, o in zip(parts, off)]); px = np.concatenate([p.px for p in parts]) / SIZE; px = np.stack([px[:, 0], 1 - px[:, 1]], -1); src = np.concatenate([getattr(p, 'src', np.full(len(p.V), -1)) for p in parts]); keys = {k: np.where((src >= 0)[:, None], d[src], 0) for k, d in D.items()}; ey = np.concatenate([np.full(len(p.V), {'eyeL': 1, 'eyeR': -1}.get(p.name, 0)) for p in parts])
    for kn, ax in (('lookX', (0, 1, 0)), ('lookY', (-1, 0, 0))):
        d = np.zeros_like(P)
        for s_ in (1, -1): k = ey == s_; d[k] = np.cross(ax, P[k] - b.eye * [s_, 1, 1]) * .38
        keys[kn] = d
    hd = mesh('face', P, F, px, np.concatenate([p.N for p in parts]), m, keys); W = np.concatenate([p.W for p in parts]); ad = bpy.data.armatures.new('bones'); arm = bpy.data.objects.new('bones', ad); bpy.context.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm; arm.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
    for i, (n, y) in enumerate((('chest', -.4), ('head', 0.))): e = ad.edit_bones.new(n); e.head = (0, y, 0); e.tail = (0, y + .04, 0)
    bpy.ops.object.mode_set(mode='OBJECT'); hd.parent = arm; md = hd.modifiers.new('a', 'ARMATURE'); md.object = arm
    for j, n in enumerate(('chest', 'head')): vg = hd.vertex_groups.new(name=n); [vg.add([int(i)], float(W[i, j]), 'REPLACE') for i in np.nonzero(W[:, j] > 1e-3)[0]]
    fm = lambda n, c: (lambda m: m)(kit.mat(n, tuple(c), .55)); t = KDTree(13380); [t.insert(V[i], i) for i in range(13380)]; t.balance(); near = np.array([t.find(Vector(x))[1] for x in np.concatenate(root)], int); near = np.concatenate([near, ls]); flip = lambda uv: np.stack([uv[:, 0], 1 - uv[:, 1]], -1)
    mesh('brow', fur[0], fur[1], flip(fur[2]), fur[3], fm('brow', A['browc']), {k: d[near] for k, d in D.items()})
    if A.get('beard'): q = np.repeat(np.array([t.find(Vector(x))[1] for x in br], int), 6); mesh('beard', bd[0], bd[1], flip(bd[2]), bd[3], fm('beard', A['hair']), {k: d[q] for k, d in D.items()})
    mesh('hair', locks[0], locks[1], flip(locks[2]), locks[3], fm('hair', A['hair']))
    f = os.path.join(ROOT, 'assets/cast', name + '.glb'); os.makedirs(os.path.dirname(f), exist_ok=True); bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', export_yup=False, export_image_format='WEBP', export_image_quality=A.get('webp', 80), export_skins=True, export_all_influences=False, export_morph=True, export_morph_normal=False, export_animations=False, export_try_sparse_sk=True, export_tangents=False); say('GLB', *(x // 1024 for x in finish.shrink(f)), 'KB', f)
    if '--view' in sys.argv: view(name, A)
def view(name, A):
    """빠른 미리보기(정면, 반측면, 옆, 뒤). 모양을 잡을 때만 쓴다. 마지막 판단은 게임 안 사진으로 한다"""
    for n in ('brow', 'hair', 'beard'):
        if n not in bpy.data.materials: continue
        m = bpy.data.materials[n]; nt, K = m.node_tree.nodes, m.node_tree.links; B = nt.get('Principled BSDF'); i = nt.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(ROOT, 'assets/mat/strand_m.webp')); i.image.colorspace_settings.name = 'Non-Color'; x = nt.new('ShaderNodeVectorMath'); x.operation = 'MULTIPLY'; x.inputs[1].default_value = tuple(A['browc' if n == 'brow' else 'hair'] * 2.2); K.new(i.outputs[0], x.inputs[0]); K.new(x.outputs[0], B.inputs['Base Color']); g_ = nt.new('ShaderNodeMath'); g_.operation = 'GREATER_THAN'; g_.inputs[1].default_value = .38; K.new(i.outputs[1], g_.inputs[0]); K.new(g_.outputs[0], B.inputs['Alpha'])
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.30, .33, .40, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .5
    for loc, e, sz, c in (((.9, .7, 1.2), 22, .5, (1, .93, .84)), ((-1.2, .5, .6), 7, .8, (.75, .85, 1)), ((-.5, .9, -1.2), 24, .5, (1, .85, .7))): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = sz; l.color = c; o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o); kit.look(o, loc, (0, .12, 0))
    C = np.array([0, .125, .03]); kit.shoot(os.path.join(ROOT, 'shots', f'pv_{name}.jpg'), [(tuple(C + 1.25 * np.array([sin(a), .03, cos(a)])), tuple(C), 17) for a in np.radians([0, 40, 90, 180])], (420, 480), 20); say('미리보기')

if __name__ == '__main__':
    for n in [a for a in sys.argv[1:] if a[0] != '-']: strand(os.path.join(ROOT, 'assets/mat/strand_m.webp')) if n == 'strand' else make(n)
