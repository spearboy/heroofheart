"""sim.py 가 남긴 덩어리를 비춰 칸 그림(플립북) assets/fx/<이름>.webp 으로 묶는다.
사용: tools/.venv/Scripts/python.exe -I tools/fx/sheet.py 이름 [--view 미리보기.jpg]
채널: R 오른쪽과 왼쪽에서 받는 빛의 차이, B 위와 아래의 차이(둘 다 0.5 가 같음), G 고르게 받는 빛, A 가리는 정도.
열이 있는 그림은 G 를 반으로 나눠 0~0.5 는 빛, 0.5~1 은 열이다. 빛의 방향은 게임이 정하므로 낮과 밤, 돌린 각도에 모두 맞는다.
칸은 왼쪽 위부터 차례로, 장마다 알맹이가 칸을 채우게 당겨 담고 게임이 z(u)=1-(1-z0)(1-u)^p 배로 되돌린다."""
import json, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = os.path.join(ROOT, 'assets', 'fx'); F4 = np.float32
# cols, rows, 칸 폭, 칸 높이, kd 연기 짙기, ks 그늘 짙기, ke 불 짙기, el 내려다보는 각, py 아래에서 잰 중심 높이, q 품질
SPEC = dict(
    boom=dict(c=8, r=8, w=256, h=256, kd=.20, ks=.085, ke=.10, el=0, py=.34, c0=(72, 52), q=80),
    smoke=dict(c=8, r=8, w=256, h=256, kd=.10, ks=.095, ke=0, el=0, py=.5, c0=None, q=80),
    flame=dict(c=8, r=8, w=160, h=256, kd=.0, ks=.0, ke=.06, el=0, py=0., c0=(52, 2), q=82, loop=14),
    ring=dict(c=6, r=8, w=340, h=170, kd=.06, ks=.055, ke=0, el=.30, py=.36, c0=(104, 3), q=80),
    splash=dict(c=6, r=6, w=256, h=256, kd=.34, ks=.07, ke=0, el=0, py=.06, c0=(88, 3), q=74, aq=80),
)


def shade(d, t, S):
    """앞(y=0)에서 뒤로 쌓으며 본다. 돌려주는 것: A, 좌우 차, 상하 차, 고른 빛, 열 (높이, 폭) 위가 0 행"""
    fire = np.clip((t - .10) / .55, 0, 1); fire = fire * fire * (3 - 2 * fire); E = S['kd'] * d * (1 - .72 * fire) + S['ke'] * fire
    lit = lambda q, ax, rev: (lambda s: .64 * np.exp(-s) + .36 * np.exp(-.18 * s))(np.flip(np.cumsum(np.flip(q, ax), ax), ax) if rev else np.cumsum(q, ax))
    k = S['ks'] * d; nz, ny, nx = d.shape
    if S['ks']: Rr, Ll, To, Bo, Fr, Ba = lit(k, 2, 1), lit(k, 2, 0), lit(k, 0, 1), lit(k, 0, 0), lit(k, 1, 0), lit(k, 1, 1); L = [(Rr - Ll), (To - Bo), (Rr + Ll + To + Bo + Fr + Ba) / 6, t]
    else: L = [d * 0, d * 0, d * 0 + 1, t]
    ce, se = np.cos(S['el']), np.sin(S['el']); H = int(nz * ce + ny * se) + 2; T = np.ones((H, nx), F4); o = np.zeros((5, H, nx), F4)
    for y in range(ny):
        e = E[:, y]
        if se:
            p = (np.arange(H) - y * se) / ce; i = np.clip(np.floor(p).astype(int), 0, nz - 2); f = np.clip(p - i, 0, 1)[:, None].astype(F4); ok = ((p >= 0) & (p <= nz - 1))[:, None]
            g = lambda a: (a[i] * (1 - f) + a[i + 1] * f) * ok
        else: g = lambda a: np.pad(a, ((0, H - nz), (0, 0)))
        e = g(e)
        if e.max() < 1e-4: continue
        w = T * (1 - np.exp(-e)); T *= np.exp(-e); o[0] += w
        for j, l in enumerate(L): o[j + 1] += w * g(l[:, y])
    A = o[0]; o[1:] /= np.maximum(A, 1e-4); return o[:, ::-1]


def cell(o, cx, cy, hw, hh, W, H):
    """중심과 반폭으로 잘라 칸 크기로. 바깥은 빈 곳"""
    P = 160; b = (cx - hw + P, cy - hh + P, cx + hw + P, cy + hh + P); A = np.pad(o[0], P); r = []
    rs = lambda a: np.asarray(Image.fromarray(a).resize((W, H), Image.BICUBIC, box=b), F4)
    a = rs(A); r.append(np.clip(a, 0, 1))
    for q in o[1:]: r.append(rs(np.pad(q, P) * A) / np.maximum(a, 1e-3))
    return np.stack(r)


def fill(c):
    """빈 곳의 색을 가까운 색으로 채워 압축과 확대에서 가장자리가 물들지 않게"""
    a = c[0]; out = c.copy(); have = np.clip(a * 30, 0, 1)
    for n in (4, 16, 64):
        h, w = a.shape; hh, ww = -(-h // n), -(-w // n); pad = lambda q: np.pad(q, ((0, hh * n - h), (0, ww * n - w))).reshape(hh, n, ww, n).mean((1, 3)); aw = pad(a) + 1e-7
        for j in range(1, 5):
            lo = pad(np.clip(c[j], -2, 2) * a) / aw; up = np.asarray(Image.fromarray(lo.astype(F4)).resize((ww * n, hh * n), Image.BILINEAR), F4)[:h, :w]; ok = np.asarray(Image.fromarray((aw > 2e-5).astype(F4)).resize((ww * n, hh * n), Image.BILINEAR), F4)[:h, :w]
            out[j] = out[j] * have + up * (1 - have)
        have = np.maximum(have, np.clip(ok, 0, 1) * (n < 64))
    return out


def make(name, view=None):
    S = SPEC[name]; D = os.path.join(HERE, 'cache', name); n = S['c'] * S['r']; loop = S.get('loop', 0); fr = []
    for i in range(n + loop):
        a = np.load(f'{D}/{i:03d}.npy').astype(F4) / 255; e = np.arange(a.shape[-1]); a[0] *= np.clip(np.minimum(e, e[::-1]) / 16, 0, 1)  # 계산 상자 끝에 닿은 연기가 칼같이 잘리지 않게
        o = shade(a[0], a[1] if len(a) > 1 else a[0] * 0, S); fr.append(o)
    if loop: # 꼬리를 머리에 녹여 끝과 처음을 잇는다
        for i in range(loop):
            k = (i + .5) / loop; k = k * k * (3 - 2 * k); x, y = fr[n + i], fr[i]; A = x[0] * (1 - k) + y[0] * k
            fr[i] = np.concatenate([A[None], (x[1:] * x[0] * (1 - k) + y[1:] * y[0] * k) / np.maximum(A, 1e-4)])
        fr = fr[:n]
    H, W = fr[0].shape[1:]; py = S['py']; asp = S['w'] / S['h']; need, C = [], []
    for o in fr:
        A = o[0]; m = A > min(.03, A.max() * .5); xs, ys = np.where(m.any(0))[0], np.where(m.any(1))[0]
        if S['c0']: cx = S['c0'][0]; cy = H - 1 - (S['c0'][1] * np.cos(S['el']) + (104 * np.sin(S['el']) if S['el'] else 0))
        else: s = A.sum(); cx = (A.sum(0) * np.arange(W)).sum() / s; cy = (A.sum(1) * np.arange(H)).sum() / s
        C.append((cx, cy)); up, dn = cy - ys[0], ys[-1] - cy
        need.append(max((max(cx - xs[0], xs[-1] - cx) + 1) / asp, (up + 1) / (2 * (1 - py)), (dn + 1) / (2 * py) if py > .02 else 0))
    need = np.array(need) * 1.05; u = np.arange(n) / (n - 1)
    if loop: z0, p, top = 1., 1., np.percentile(need, 88)  # 어쩌다 멀리 나간 불똥은 가장자리에서 옅게 지운다
    else:
        best = None
        for z0 in np.arange(.1, 1.01, .02):
            for p in (1, 1.5, 2, 2.5, 3, 4, 5, 6):
                z = 1 - (1 - z0) * (1 - u) ** p; k = (need / z).max(); s = ((k * z) ** 2).sum()
                if best is None or s < best[0]: best = (s, z0, p, k)
        _, z0, p, top = best
    amb = max(np.percentile(o[3][o[0] > .3], 99) for o in fr[2:] if (o[0] > .3).any()) if S['ks'] else 1
    w, h = S['w'], S['h']; sheet = np.zeros((S['r'] * h, S['c'] * w, 4), F4); fade = np.minimum(1, np.minimum.outer(np.minimum(np.arange(h), np.arange(h)[::-1]) + .5 if py > .02 else np.arange(h) + .5, np.minimum(np.arange(w), np.arange(w)[::-1]) + .5) / (16 if loop else 7))
    for i, o in enumerate(fr):
        hh = top * (1 - (1 - z0) * (1 - u[i]) ** p); cx, cy = C[i]; c = fill(cell(o, cx, cy - hh * (1 - 2 * py), hh * asp, hh, w, h)); G = np.clip(c[3] / amb, 0, 1)
        if S['ke']: e = np.clip(c[4] * (.45 + .55 * c[0] ** .7 if loop else 1), 0, 1); q = np.clip(e / .15, 0, 1); G = .5 * (G * (1 - q) + q) + .5 * e
        y, x = i // S['c'] * h, i % S['c'] * w; sheet[y:y + h, x:x + w] = np.stack([.5 + .62 * c[1], G, .5 + .62 * c[2], c[0] * fade], -1)
    im = (np.clip(sheet, 0, 1) * 255 + .5).astype(np.uint8); os.makedirs(OUT, exist_ok=True); f = f'{OUT}/{name}.webp'
    Image.fromarray(im, 'RGBA').save(f, quality=S['q'], method=6, exact=True, alpha_quality=S.get('aq', 95))
    b = np.asarray(Image.open(f).convert('RGBA')).astype(F4); m = im[..., 3:] > 20; err = [float((abs(b[..., j] - im[..., j]) * m[..., 0]).sum() / m.sum()) for j in range(4)]
    print(json.dumps(dict(name=name, MB=round(os.path.getsize(f) / 1048576, 3), size=im.shape[:2], z0=round(float(z0), 2), p=p, half=round(float(top), 1), fill=round(float((im[..., 3] > 8).mean()), 2), err=[round(e, 1) for e in err])))
    if view: preview(b / 255, S, view)


def preview(b, S, f):
    """게임 셰이더와 같은 식으로 낮빛에 물들여 본다"""
    w, h, c = S['w'], S['h'], S['c']; pick = [int(k) for k in np.linspace(0, c * S['r'] - 1, 16)]; out = np.zeros((2 * h, 8 * w, 3), F4); y0 = np.linspace(.62, .42, h)[:, None, None]; bg = np.concatenate([y0 * .85, y0 * .9, y0], -1) ** 2.2
    for j, i in enumerate(pick):
        q = b[i // c * h:i // c * h + h, i % c * w:i % c * w + w]; a = q[..., 3:]; G = q[..., 1:2] * (2 if S['ke'] else 1); e = np.clip(G - 1, 0, 1); G = np.minimum(G, 1); s = np.array([-.55, .7])
        base = np.array([.05, .045, .045] if S['ke'] else [.62, .55, .48]); sun = np.array([1.5, 1.2, .9]); lit = np.maximum(0, G * .8 + ((q[..., :1] - .5) * s[0] + (q[..., 2:3] - .5) * s[1]) * 1.1); o = base * (np.array([.35, .4, .5]) * (.3 + .7 * G) + sun * lit)
        k = np.clip(e * 1.15, 0, 1); ss = lambda a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((k - a) / (b - a), 0, 1)); fc = np.array([1., .25, .035]); fire = fc * np.array([.5, .3, .3]) * ss(0, .3) + (np.array([2.6, 1.0, .16]) - fc * .4) * ss(.2, .6) + np.array([2.5, 2.4, 1.1]) * ss(.55, 1.)
        o = o * (1 - ss(.0, .35)) + fire; y, x = j // 8 * h, j % 8 * w; r = bg * (1 - a * (1 - .5 * ss(.2, .8))) + o * a; r = r * 1.0; r = (r * (2.51 * r + .03)) / (r * (2.43 * r + .59) + .14); out[y:y + h, x:x + w] = np.clip(r, 0, 1) ** (1 / 2.2)
    Image.fromarray((out * 255).astype(np.uint8)).save(f, quality=90)


if __name__ == '__main__':
    v = sys.argv[sys.argv.index('--view') + 1] if '--view' in sys.argv else None
    make(sys.argv[1], v)
