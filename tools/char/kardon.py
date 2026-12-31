"""카르돈(KARDON): 천막 폭파 사건을 맡았던 형사. 경찰이 헬과 한패인 것을 알고 배지를 그어 버린 뒤, 압수품 창고의 추진기와 화기를 몸에 두르고 날아다니는 자경단.
남색 경찰 외투(한쪽 견장은 뜯겼다), 칼자국 난 은배지, 용접 가면, 등의 추진기 한 쌍과 '경찰'을 그어 지운 덮개, 오른팔 기관포, 왼팔 줄 발사기, 왼 어깨 유도탄 발사대
bosskit 이 이 파일의 along loft oval shell turn 을, boss_kairon 이 badge badgeart 를 가져다 쓴다. 앞의 다섯은 고치지 않는다"""
import numpy as np
import math
import mh
from kit import *
from asher import flat, foot
W = 1.2
def spec():
    lr = mh.lr; s = mh.macro(sex=1, muscle=.96, weight=.60, race=(.75, .15, .10), ideal=.9)
    s.update({'torso/torso-vshape-incr': .55, 'torso/torso-muscle-pectoral-incr': .5, 'torso/torso-muscle-dorsi-incr': .6, 'torso/torso-scale-horiz-incr': .45, 'torso/torso-scale-depth-incr': .35, 'torso/measure-shoulder-dist-incr': .5,
              'neck/neck-scale-horiz-incr': .5, 'neck/neck-scale-depth-incr': .4, 'hip/hip-scale-horiz-incr': .35,
              # 얼굴: 네모난 턱, 넓은 코, 두꺼운 눈썹뼈. 가면 안에 들어가므로 귀는 붙인다
              'head/head-square': .4, 'head/head-scale-vert-decr': .5, 'head/head-scale-horiz-decr': .5, 'head/head-scale-depth-decr': .7, 'head/head-age-incr': .35, 'chin/chin-width-incr': .4, 'chin/chin-bones-incr': .4, 'nose/nose-width2-incr': .3, 'nose/nose-hump-incr': .3, 'eyebrows/eyebrows-trans-down': .4, 'eyebrows/eyebrows-angle-down': .3})
    for k, w in (('arms/*-upperarm-muscle-incr', .5), ('arms/*-upperarm-shoulder-muscle-incr', .4), ('arms/*-lowerarm-muscle-incr', .5), ('legs/*-upperleg-muscle-incr', .4), ('legs/*-lowerleg-muscle-incr', .4), ('hands/*-hand-scale-incr', .35), ('hands/*-hand-fingers-diameter-incr', .5), ('ears/*-ear-scale-decr', .6), ('ears/*-ear-wing-decr', 1.)): s.update(lr(k, w))
    return s

# ───────────── 갑옷 전용 곡면과 부품 도우미
I3 = np.eye(3); val = lambda f, u: f(u) if callable(f) else np.full_like(u, f, float); bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
def rows(R, n=240, s=6):
    r = np.array(R, float); y = np.linspace(r[0, 0], r[-1, 0], n); return y, blur(np.stack([np.interp(y, r[:, 0], r[:, k]) for k in range(1, r.shape[1])], -1), 0, s)
def oval(R_, n=2.4, R=I3, p=np.zeros(3), c=None, body=None, pad=.008):
    """갑옷의 부피: 높이마다 (바깥, 안, 앞, 뒤) 반지름을 주면 초타원으로 잇는다. body 를 주면 어디서나 몸보다 pad 이상 바깥"""
    y_, q = rows(R_)
    def rad(a, y):
        s, k = sin(a), cos(a); w = [np.interp(y, y_, q[:, i]) for i in range(4)]; r = (abs(s / np.where(s > 0, w[0], w[1])) ** n + abs(k / np.where(k > 0, w[2], w[3])) ** n) ** (-1 / n)
        if body is not None: d = r - body.rad(a, y) - pad; r = r - d + .004 * np.logaddexp(0, d / .004)
        return r
    def f(a, y, o=0):
        a, y, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float), np.asarray(o, float)); r = rad(a, y) + o; cx, cz = c(y) if c else (0, 0); return np.stack([cx + sin(a) * r, y, cz + cos(a) * r], -1) @ R.T + p
    f.rad = rad; return f
def inside(q):
    """안벽이 더 긴 돌림 모양은 revolve 가 앞뒤를 거꾸로 잡는다. 되돌린다"""
    q.N = -q.N; q.F = q.F[:, ::-1]; return q
def turn(q, c):
    """바깥을 보게: c(정점마다의 안쪽 점)에서 멀어지는 쪽"""
    if np.sum((q.V - c) * q.N) < 0: q.N = -q.N; q.F = q.F[:, ::-1]
    g = np.cross(q.V[q.F[:, 1]] - q.V[q.F[:, 0]], q.V[q.F[:, 2]] - q.V[q.F[:, 0]])
    if np.sum(g * q.N[q.F[:, 0]]) < 0: q.F = q.F[:, ::-1]
    return q
def shell(name, surf, a0, a1, bot, top, off, th, bev, nu, nv, mat, W, mod='armor', gap=.006, **k):
    """판금 + 안쪽 면. 몸에서 뜬 판은 뒤집어 봐도 속이 비지 않는다"""
    p = panel(name, surf, a0, a1, bot, top, off, th, bev, nu, nv, mat, W, mod, gap=gap, **k); f = lambda u, v, o=off - gap * .9: surf(lerp(a0, a1, u), lerp(val(bot, u), val(top, u), v), o + 0 * u)
    q = sheet(name + '_lin', f, np.linspace(0, 1, max(nu * 2 // 3, 4) + 1), np.linspace(0, 1, max(nv // 2, 2) + 1), 'liner', W, mod, back=False, hem=(0, 0, 0, 0), dens=.3)[0]; q.name = name + '_in'; out = f(q.A['u'], q.A['v'], off + .03); return [p, turn(q, out)]
def loft(name, pts, rad, mat, W, mod, nu=12, nv=12, up=(0, 0, 1), sq=2., flat=1., dens=1., vs=None, rib=None):
    """길을 따라 굵기가 변하는 관, 뿔, 호스. rad(v), flat 은 위쪽 두께 비율, sq 는 단면의 네모난 정도"""
    P = np.asarray(pts, float); U = np.asarray(up, float); r_ = rad if callable(rad) else (lambda v: rad + 0 * v)
    def f(u, v):
        c = spline(P, v); t = unit(spline(P, clamp(v + .01)) - spline(P, clamp(v - .01))); s = unit(np.cross(t, U)); w = np.cross(s, t); a = u * 2 * pi; k = (abs(cos(a)) ** sq + abs(sin(a)) ** sq) ** (-1 / sq); r = r_(v) + (rib(v) if rib else 0); return c + (cos(a) * k * r)[..., None] * s + (sin(a) * k * r * (flat(v) if callable(flat) else flat))[..., None] * w
    q = sheet(name, f, np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1) if vs is None else vs, mat, W, mod, back=False, hem=(0, 0, 0, 0), dens=dens)[0]; return turn(q, spline(P, q.A['v']))
def along(a, b, front=(0, 0, 1)):
    """a→b 를 세로축으로 하는 회전"""
    y = unit(np.asarray(b, float) - a); x = unit(np.cross(y, front)); return np.stack([x, y, np.cross(x, y)], 1)
def piston(name, a, b, r, W, mod, k=.52):
    """유압 피스톤: 황동 눈고리, 검은 실린더, 빛나는 로드"""
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); R = along(a, b); eye = [(.0004, -r * 1.15), (r * .8, -r * .85), (r * 1.12, 0), (r * .8, r * .85), (r * .5, r * 1.15)]; m = L * k
    return [revolve(name + 'e0', eye, a, R, 'bronze', W, mod, 10), revolve(name + 'c', [(r * .6, r), (r * 1.0, r * 1.25), (r * 1.0, r * 2.0), (r * .9, r * 2.2), (r * .9, m - r * .9), (r * 1.06, m - r * .7), (r * 1.06, m), (r * .5, m + r * .15)], a, R, 'gunr', W, mod, 12), revolve(name + 'r', [(r * .48, m), (r * .48, L - r)], a, R, 'steel2r', W, mod, 10), revolve(name + 'e1', [(x, -y) for x, y in eye][::-1], b, R, 'bronze', W, mod, 10)]

# ───────────── 이 도시 경찰의 글자와 배지. 카이론도 배지를 가져다 쓴다. 그쪽에서는 build 가 돌지 않으므로 여기서는 S 를 쓰지 않는다
_o = lambda x, y, a, b: [(x + a * math.cos(t), y + b * math.sin(t)) for t in np.linspace(0, 2 * pi, 19)]
GLYPH = {   # 틀에 대고 찍는 굵은 글자: 상자(-1~1) 안의 꺾은선
    '경': [[(-.86, .80), (-.10, .80), (-.26, .28), (-.84, -.06)], [(.14, .56), (.70, .56)], [(.08, .16), (.70, .16)], [(.70, .92), (.70, -.12)], _o(.10, -.58, .56, .32)],
    '찰': [[(-.40, .96), (-.40, .74)], [(-.88, .66), (.10, .66)], [(-.40, .62), (-.52, .30), (-.90, .02)], [(-.46, .40), (-.24, .16), (.08, .02)], [(.52, .94), (.52, .0)], [(.52, .46), (.92, .46)], [(-.62, -.22), (.56, -.22), (.56, -.55), (-.58, -.55), (-.58, -.90), (.66, -.90)]],
    '압': [_o(-.40, .46, .42, .40), [(.50, .94), (.50, -.04)], [(.50, .46), (.92, .46)], [(-.56, -.16), (-.56, -.90), (.52, -.90), (.52, -.16)], [(-.56, -.52), (.52, -.52)]],
    '수': [[(0, .92), (-.14, .56), (-.74, .20)], [(-.06, .62), (.24, .36), (.74, .20)], [(-.90, -.14), (.90, -.14)], [(0, -.14), (0, -.94)]],
    '품': [[(-.70, .90), (.70, .90)], [(-.34, .90), (-.30, .42)], [(.34, .90), (.30, .42)], [(-.76, .40), (.76, .40)], [(-.92, .06), (.92, .06)], [(0, .06), (0, -.24)], [(-.58, -.30), (.58, -.30), (.58, -.92), (-.58, -.92), (-.58, -.30)]],
    '0': [[(-.5, -.9), (.5, -.9), (.5, .9), (-.5, .9), (-.5, -.9)]], '1': [[(-.35, .5), (.05, .9), (.05, -.9)]], '2': [[(-.5, .9), (.5, .9), (.5, .05), (-.5, -.05), (-.5, -.9), (.5, -.9)]], '3': [[(-.5, .9), (.5, .9), (.5, -.9), (-.5, -.9)], [(-.2, 0), (.5, 0)]], '4': [[(.25, -.9), (.25, .9), (-.55, -.35), (.6, -.35)]], '7': [[(-.5, .9), (.5, .9), (-.1, -.9)]], '-': [[(-.35, 0), (.35, 0)]]}
def pen(x, y, text, w, h, gap, cy=0.):
    """글자 줄(가운데 맞춤)까지의 거리. 획의 끝은 반듯하다. x 는 읽는 쪽으로 커진다"""
    D = np.full(np.shape(x), 9.); near = (abs(x) < len(text) * (w + gap) / 2 + w) & (abs(y - cy) < h); x, y = x[near], y[near]; best = np.full(x.shape, 9.)      # 글씨 둘레만 잰다
    for i, ch in enumerate(text):
        for q in GLYPH[ch]:
            q = np.asarray(q, float) * [w / 2, h / 2] + [(i - (len(text) - 1) / 2) * (w + gap), cy]
            for a, b_ in zip(q, q[1:]): l = np.linalg.norm(b_ - a) / 2; t = (b_ - a) / (2 * l); o = (a + b_) / 2; best = np.minimum(best, np.maximum(abs((x - o[0]) * t[0] + (y - o[1]) * t[1]) - l, abs((y - o[1]) * t[0] - (x - o[0]) * t[1])))
    D[near] = best; return D
def brushed(x, y, a, b_, w, seed, dry=.5):
    """마른 붓으로 거칠게 그은 줄 0~1: 끝으로 갈수록 붓털 자국이 갈라진다. 칠이 흘러내린 자국을 더한다"""
    a, b_ = np.asarray(a, float), np.asarray(b_, float); L = np.linalg.norm(b_ - a); t = (b_ - a) / L; s_, q = (x - a[0]) * t[0] + (y - a[1]) * t[1], (y - a[1]) * t[0] - (x - a[0]) * t[1]; q = q + .006 * np.sin(s_ / L * 3.4 + seed); k = clamp(s_ / L)
    e = noise(np.stack([s_ * 60, 0 * s_ + seed, 0 * s_], -1)); hair = noise(np.stack([q / w * 7.5, s_ * 9, 0 * s_ + seed], -1)) * .7 + .3 * noise(np.stack([q / w * 17, s_ * 30, 0 * s_ + seed], -1)); r = ss(1.10, .86, abs(q) / (w * (.86 + .30 * e))) * ss(-.012, .004, s_ + .02 * (hair - .5)) * ss(L + .006, L - .030, s_ + .05 * (hair - .5)); r = r * ss(dry * k ** 1.5 * .62 - .03, dry * k ** 1.5 * .62 + .07, hair)
    g = np.random.default_rng(seed); out = r
    for i in range(6): p = a + (b_ - a) * g.uniform(.04, .80); l = g.uniform(.018, .062); dw = g.uniform(.0016, .0028); d = p[1] - y; out = np.maximum(out, ss(dw * 1.25, dw * .75, np.hypot(x - p[0] - .0012 * np.sin(d * 90 + i), np.maximum(d - l, 0) * .8)) * (d > 0))
    return clamp(out)

SHIELD = np.array([(0, -1.20), (.60, -.86), (.92, -.36), (1., .34), (.82, .94), (.42, .84), (0, 1.12), (-.42, .84), (-.82, .94), (-1., .34), (-.92, -.36), (-.60, -.86)])      # 반시계 방향. 귀가 선 방패
SLASH = dict(p=(.02, .02), t=unit(np.array([.72, -.70])), w0=.030, w1=.115, L=1.45)      # 칼자국: 지나는 점, 방향, 처음과 끝의 반 너비
def _slash(x, y): t, p = SLASH['t'], SLASH['p']; s_ = (x - p[0]) * t[0] + (y - p[1]) * t[1]; return s_, (y - p[1]) * t[0] - (x - p[0]) * t[1], lerp(SLASH['w0'], SLASH['w1'], (s_ / SLASH['L'] + 1) / 2)
def badge(name, O, R, r, W, mat, mod='outfit', back='leather', cut=False, dens=2.2):
    """경찰 배지: 어두운 받침, 비스듬히 깎은 테, 한 단 꺼진 바닥, 솟은 둥근 인장. r 은 반 너비(m), R 은 frame 틀(옆, 위, 바깥). cut 이면 칼로 깊게 파인 골이 테까지 지나간다. 그림은 badgeart 가 그린다"""
    n = len(SHIELD); T, out = [], []; P2 = np.concatenate([lerp(SHIELD, np.roll(SHIELD, -1, 0), k / 3)[:, None] for k in range(3)], 1).reshape(-1, 2); th = np.arctan2(P2[:, 1], P2[:, 0]); ci = np.stack([cos(th), sin(th)], -1)
    ring_ = lambda q, z: np.c_[q, np.full(len(q), z)]; rings = [[ring_(SHIELD * k, z) for k, z in ((1.03, .0), (1.0, .13), (.955, .185), (.865, .185), (.825, .095))], [ring_(P2 * .825, .095), ring_(lerp(P2 * .66, ci * .62, .5), .120), ring_(ci * .535, .110)], [ring_(ci * a, z) for a, z in ((.535, .110), (.495, .205), (.455, .222), (.405, .222), (.375, .185), (.18, .215), (0, .222))]]
    for g, L in enumerate(rings):                                             # 테와 바닥은 면마다 각이 서고 인장은 둥글다
        for A, B in zip(L, L[1:]):
            A2, B2 = np.roll(A, -1, 0), np.roll(B, -1, 0); m = unit(np.cross(A2 - A, B - A) + np.cross(B2 - A2, B - A2))
            na, nb = (m, m) if g < 2 else (unit(m + np.roll(m, 1, 0)), unit(m + np.roll(m, -1, 0)))
            for i in range(len(A)): T.append([(A[i], na[i]), (A2[i], nb[i]), (B2[i], nb[i])]); T.append([(A[i], na[i]), (B2[i], nb[i]), (B[i], na[i])])
    T = np.array([[np.r_[p, q] for p, q in t] for t in T])
    if cut:                                                                  # 골의 두 벽까지 삼각형을 자르고, 잘린 자리마다 바닥으로 내려가는 비탈을 세운다
        K_ = []
        for sg in (1, -1):
            for t in T:
                _, q, hw = _slash(t[:, 0], t[:, 1]); f = sg * q - hw; p, e = [], []
                for i in range(3):
                    j = (i + 1) % 3
                    if f[i] >= 0: p.append(t[i])
                    if (f[i] >= 0) != (f[j] >= 0): x = lerp(t[i], t[j], f[i] / (f[i] - f[j])); p.append(x); e.append(x)
                K_ += [[p[0], p[i], p[i + 1]] for i in range(1, len(p) - 1)]
                if len(e) == 2 and np.linalg.norm(e[0][:2] - e[1][:2]) > 1e-5:
                    lo = []
                    for x in e: s_, q_, _ = _slash(x[0], x[1]); lo.append(np.r_[np.array(SLASH['p']) + s_ * SLASH['t'], .015])
                    a, b_, d, c_ = e[0][:3], e[1][:3], lo[1], lo[0]; m = unit(np.cross(b_ - a, c_ - a))
                    if m[2] < 0: a, b_, c_, d = b_, a, d, c_; m = -m
                    K_ += [[np.r_[a, m], np.r_[b_, m], np.r_[d, m]], [np.r_[a, m], np.r_[d, m], np.r_[c_, m]]]
        T = np.array(K_)
    V, F = np.unique(np.round(T.reshape(-1, 6), 6), axis=0, return_inverse=True); F = F.reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; X, N = V[:, :3], V[:, 3:]
    z = np.zeros(len(X)); q = Part(name, O + X * r @ np.asarray(R).T, F, X[:, :2] * r, mat, W, mod, dens, None, dict(px=X[:, 0], py=X[:, 1], d=z + .05), unit(N) @ np.asarray(R).T)
    if back:                                                                 # 받침: 배지보다 조금 큰 어두운 판. 배지와의 사이에 그림자 틈이 생긴다
        B = [ring_(SHIELD * 1.17, -.16), ring_(SHIELD * 1.17, -.03), ring_(SHIELD * 1.12, .0), ring_(SHIELD * 0, .0)]; T = []
        for A, C in zip(B, B[1:]): A2, C2 = np.roll(A, -1, 0), np.roll(C, -1, 0); m = unit(np.cross(A2 - A, C - A) + np.cross(C2 - A2, C - A2)); [T.extend([[np.r_[A[i], m[i]], np.r_[A2[i], m[i]], np.r_[C2[i], m[i]]], [np.r_[A[i], m[i]], np.r_[C2[i], m[i]], np.r_[C[i], m[i]]]]) for i in range(n)]
        V, F = np.unique(np.round(np.array(T).reshape(-1, 6), 6), axis=0, return_inverse=True); F = F.reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; X, N = V[:, :3], V[:, 3:]; k = 1 + .10 * (X[:, 2] < -.1); out.append(Part(name + '_bk', O + X * r @ np.asarray(R).T, F, X[:, :2] * k[:, None] * r, back, W, mod, .9, None, dict(px=X[:, 0], py=X[:, 1], d=np.full(len(X), .05), su=X[:, 0] * r, sv=X[:, 1] * r), unit(N) @ np.asarray(R).T))
    return [q] + out
def badgeart(out, c, k, m, r, metal=(.66, .68, .72), wash=(.050, .056, .070), number='0704', cut=False, wear=.5):
    """배지의 그림. k 배지 마스크, r 은 badge 와 같은 반 너비. 불 켜진 망루와 그 빛살이 이 도시 경찰의 표시다"""
    x, y, P = c['px'], c['py'], c['P']; n = m.fbm(P, 60, 4, 5); n9 = m.fbm(P, 260, 2, 3); rs = np.hypot(x, y); a = np.arctan2(y, x); p = np.concatenate([lerp(SHIELD, np.roll(SHIELD, -1, 0), t)[:, None] for t in np.linspace(0, 1, 16, endpoint=False)], 1).reshape(-1, 2); th = np.arctan2(p[:, 1], p[:, 0]); o = np.argsort(th); kk = rs / np.interp(a, th[o], np.linalg.norm(p, axis=1)[o], period=2 * pi)      # kk: 0 가운데 → 1 윤곽
    k = np.asarray(k, float); M_ = np.asarray(metal, float); fl = (kk < .84) * (rs > .52) * 1.; top = fl * (y > .60) * (abs(x) < .66); bot = fl * (y < -.60); col = M_ * (.74 + .42 * n + .16 * (n9 - .5))[..., None]; h = .0003 * (n9 - .5); rough = .27 + .16 * (n - .5)
    ray = .5 + .5 * cos(a * 40); fld = fl * (1 - np.maximum(top, bot)); col = m.mix(col, np.asarray(wash, float) + col * (.10 + .34 * ray ** 2)[..., None], fld * .92); h += .0010 * ray * fld; col = m.mix(col, np.asarray(wash, float) * .7 + 0 * P, np.maximum(top, bot))      # 꺼진 바닥은 옻칠, 빛살만 드러난다
    t1 = pen(x, y, '경찰', .30, .235, .12, .735); t2 = pen(x, y, number, .115, .19, .055, -.735); let = np.maximum(ss(.030, .018, t1) * top, ss(.026, .014, t2) * bot); col = m.mix(col, M_ * 1.15 + 0 * P, let); h += .0011 * let
    X = abs(x); tower = np.minimum.reduce([np.maximum(X - .052 - .03 * ss(.10, -.26, y), abs(y + .06) - .20), np.maximum(X - .090, abs(y - .165) - .020), np.hypot(x, y - .235) - .050, np.maximum(X + (y - .29) * .9 - .062, .285 - y), np.maximum(abs(X - .185) - .050, abs(y + .150) - .110), np.maximum(X - .30, abs(y + .275) - .016)]); beam = np.maximum(abs(abs(np.arctan2(y - .235, X)) - .0 - .22 * np.sign(y - .235)) - .12, .10 - np.hypot(X, y - .235)); g = (rs < .365) * 1.; e = ss(.012, -.006, tower) * g; bm = ss(.02, -.03, beam) * g * (X > .09); col = m.mix(col, M_ * .30 + 0 * P, g * (1 - e) * (1 - bm) * .78); h += .0013 * e + .0006 * bm; col = m.mix(col, M_ * 1.12 + 0 * P, e)      # 망루, 등불, 양쪽 빛살, 낮은 두 채
    dot = np.hypot((np.mod(a / (2 * pi) * 28, 1) - .5) * 2 * pi / 28 * rs, rs - .431); dt = ss(.021, .013, dot); h += .0008 * dt; col = m.mix(col, M_ * .35 + 0 * P, m.g(dot, .024, .008) * (abs(rs - .431) < .04) * .8)
    for q, w in ((rs - .515, .020), (kk - .838, .016), (rs - .375, .014)): col = m.mix(col, np.asarray(wash, float) * .35 + 0 * P, clamp(.85 * m.g(q, 0, w)))
    sc = m.scratch(P, 9) * wear; col = m.mix(col, M_ * 1.25 + 0 * P, sc * .5); h -= .0002 * sc; d_ = clamp((.62 - c['ao']) * 1.4) * .8; col = m.mix(col, np.asarray(wash, float) * .4 + 0 * P, d_); metal_ = 1 - .75 * clamp(np.maximum(fld * (1 - ray ** 2), np.maximum(top, bot)) * (1 - let)) - .3 * d_
    if cut:                                                                  # 갓 갈라진 쇠의 벽, 검은 바닥, 말려 올라온 입술, 빗나간 칼끝 자국
        s_, q, hw = _slash(x, y); t = abs(q) / hw; i = ss(1.04, .98, t); w = m.mix(m.rgb(.004, .004, .005) + 0 * P, M_ * 1.05 * (.7 + .6 * n9)[..., None], ss(.30, .95, t)); col = m.mix(col, w, i); rough = lerp(rough, .34, i); metal_ = lerp(metal_, ss(.2, .6, t), i); lip = m.g(t, 1.0 + .028 / hw, .024 / hw) * (1 - i); h += .0014 * lip * (.5 + n9); col = m.mix(col, M_ * 1.45 + 0 * P, clamp(lip * .9)); q2 = q + .30 - .06 * s_; z = m.g(q2, 0, .014) * ss(-.75, -.45, s_) * ss(.55, .30, s_); h -= .0011 * z; col = m.mix(col, m.rgb(.02, .02, .022) + 0 * P, z * .8); col = m.mix(col, M_ * 1.35 + 0 * P, m.g(abs(q2), .026, .011) * ss(-.75, -.45, s_) * ss(.55, .30, s_) * .7)
    out['col'] = m.mix(out['col'], np.maximum(col, 0), k); out['metal'] = lerp(out['metal'], clamp(metal_), k); out['rough'] = lerp(out['rough'], clamp(rough + .25 * d_, .12, 1), k); out['h'] = lerp(out['h'], h, k)
def seat(tree, at, n, r):
    """딱딱한 물건을 옷 위에 얹을 자리: 발자국 안의 겉면에 평면을 맞추고 가장 솟은 곳에 닿게 한다. (중심, 틀)"""
    at, n = np.asarray(at, float), unit(np.asarray(n, float))
    for _ in range(3):
        x = unit(np.cross([0, 1., 0], n)); R = np.stack([x, np.cross(n, x), n], 1); H = []
        for a in np.linspace(-1, 1, 7):
            for e in np.linspace(-1.15, 1.05, 8): h = tree.ray_cast(Vector(at + R @ np.array([a * r, e * r, .15])), Vector(-n), .4); H += [np.array(h[0])] if h[0] is not None else []
        H = np.array(H); c = H.mean(0); m = np.linalg.svd(H - c)[2][2]; at = at + n * ((c - at) @ n); n = m * np.sign(m @ n)
    x = unit(np.cross([0, 1., 0], n)); return at + n * ((H - at) @ n).max(), np.stack([x, np.cross(n, x), n], 1)
def ticket(name, pin, R, W, m, w=.046, h=.074, sway=.0):
    """노란 압수품 꼬리표: 모서리를 자른 휜 판지와 철사 고리. pin 묶인 자리, R 틀(옆, 위, 바깥)"""
    X, Y, Z = np.asarray(R, float).T; o = np.asarray(pin, float) - Y * .020 + Z * .007; f = lambda u, v: o + ((.5 - u) * w * lerp(.52, 1., ss(-.02, .15, v)))[..., None] * X + (.012 - v * h)[..., None] * Y + (.010 * v ** 2 + .005 * sin(v * 5 + 1) * (u - .5) * 2 + .006 * (2 * u - 1) ** 2 * v + sway * v)[..., None] * Z
    q = sheet(name, f, LP(5), np.array([0, .15, .40, .70, 1.]), 'ticket', W, m, .0022, back=True, dens=2.3, hem=(1, 1, 1, 1)); g = lambda x, y, z: np.asarray(pin, float) + X * x + Y * y + Z * z
    return [*q, loft(name + 'w', [g(-.002, .004, -.006), g(-.005, .001, .006), g(-.003, -.012, .012), g(.0, -.020, .012), g(.002, -.020, .003), g(.004, -.010, .003), g(.005, .001, .004), g(.002, .004, -.006)], .0011, 'steelw', W, m, 4, 12, dens=.6)]

# ───────────── 카르돈
TAILS, EXTRA, SITES, S = [], [], {}, {}          # SITES: 게임이 효과를 붙일 자리 {이름: (뼈, 세계 좌표, 방향)}. 제작 기록에 뼈 기준 값으로 찍힌다
LP = lambda n: np.linspace(0, 1, n)
mid = lambda u: abs(2 * u - 1)
def flat_(q): return [z for x in q for z in (flat_(x) if isinstance(x, (list, tuple)) else [x])]
def mod(m, *q):
    """bosskit 부품은 모두 outfit 으로 나온다. 묶음을 바꾼다"""
    q = flat_(q)
    for x in q: x.mod = m
    return q

def flat_x(q):
    """겉과 안이 바뀐 면을 되돌린다"""
    q.N, q.F = -q.N, q.F[:, ::-1]; return q
def crate(name, O, R, size, mat, W, m, th=.005, bev=.005, dens=1.2, faces='fudlr', nu=2, nv=2):
    """철판 다섯 장을 용접한 상자. O 뒷면 중심, R 틀(옆, 위, 바깥), size (너비, 높이, 두께)"""
    w, h, d = size; X, Y, Z = np.asarray(R, float).T; O = np.asarray(O, float); e = .75 * th; F = dict(f=(O + Z * (d - th), X, Y, Z, w, h), b=(O + Z * th, -X, Y, -Z, w, h), u=(O + Y * (h / 2 - th) + Z * d / 2, X, -Z, Y, w, d), d=(O - Y * (h / 2 - th) + Z * d / 2, X, Z, -Y, w, d), r=(O + X * (w / 2 - th) + Z * d / 2, -Z, Y, X, d, h), l=(O - X * (w / 2 - th) + Z * d / 2, Z, Y, -X, d, h)); out = []
    for k in faces:
        c, x, y, n, a, t = F[k]; f = lambda p, q, o, c=c, x=x, y=y, n=n: c + np.asarray(p)[..., None] * x + np.asarray(q)[..., None] * y + np.asarray(o)[..., None] * n
        out.append(panel(f'{name}_{k}', lambda p, q, o, f=f: f(*np.broadcast_arrays(p, q, o)), -a / 2 + e, a / 2 - e, -t / 2 + e, t / 2 - e, 0., th, bev, nu, nv, mat, W, m, gap=.004, dens=dens))
    return out

def build(b):
    import bosskit as K, skin
    from bosskit import axes, frame, ring, rod, rv
    K.tailbones(b, 2); M, B = b.M, b.B; TAILS.clear(); EXTRA.clear(); SITES.clear(); P, add, pair = K.bag(); S['b'] = b; S['K'] = K; rng = np.random.default_rng(5); o_ = pi / 2
    T, T2 = M['torso'], M['torso2']; CH, PV, HD, CL = {'chest': 1}, {'pelvis': 1}, {'head': 1}, {'clL': 1}; AN, KNE, EL = {'anL': 1}, {'knL': 1}, {'elL': 1}
    BK = np.array([[-1., 0, 0], [0, 1, 0], [0, 0, -1]]); RX = axes([1, 0, 0])                                     # 등을 보는 틀(옆, 위, 바깥), 옆으로 누운 축
    def pairw(*q):
        """가중치가 배열인 부품의 좌우 사본"""
        for x in flat_(q): y = skin.flip(x, b); y.split = getattr(x, 'split', False); P.extend([x, y])
    def band(name, f, y, w, h, mat, W, m, off=0., n=20, a0=0, a1=None, dens=.9):
        """둘레를 감는 띠. a1 을 주면 열린 띠"""
        a = np.linspace(a0, a1, n) if a1 is not None else np.linspace(0, 2 * pi, n, endpoint=False); p = f(a, 0 * a + y, off); return sweep(name, p, flat(w, h), mat, W, m, up=f(a, 0 * a + y, off + .03) - p, closed=a1 is None, dens=dens)
    # ───── 속옷과 소매: 두꺼운 바지, 외투 소매
    q = K.thick(b, off=.013, relax=14, mat='trouser', foot_=.16, fold=.007, top=.46, k=.55, dens=.8)[0]; main = q.W.argmax(1); arm = np.isin(main, [b.ix[n] for n in ('shL', 'shUL', 'elL', 'elHL', 'wrL')])[q.F].mean(1) > .5; low = q.V[q.F].mean(1)[:, 1] < .06; fy = ((q.V - B['elL'].p) @ B['elL'].R)[q.F].mean(1)[:, 1]; cuff = (fy < -.085) & np.isin(main, [b.ix[n] for n in ('elL', 'wrL')])[q.F].all(1); arm &= ~cuff
    for nm, m_, mt, k in (('sleeve', 'arms', 'coat', arm), ('trouser', 'legs', 'trouser', ~arm & low & ~cuff), ('vest', 'outfit', 'coat', ~arm & ~low & ~cuff)):
        x = pick(q, q.F[k]); x.name = nm; x.mod = m_; x.mat = mt; S[nm] = x
    # ───── 외투 몸통: 술통처럼 두툼하고 앞은 비껴 여민다
    CU = oval([(-.10, .200, .200, .158, .142), (-.04, .192, .192, .152, .136), (.05, .180, .180, .146, .124), (.15, .186, .186, .154, .132), (.25, .208, .208, .168, .146), (.32, .214, .214, .164, .147), (.38, .198, .198, .144, .134), (.44, .152, .152, .114, .114)], 2.3, c=T.c, body=T2, pad=.012)
    sd = lambda a: np.exp(-(np.minimum(abs(a - o_), abs(a - 3 * o_)) / .50) ** 2)
    crease = lambda a, y: .0035 * sin(y * 70 + 3 * sin(a * 2) + a * 2) * ss(.20, .06, abs(y - .02)) + .0030 * sin(a * 7 + y * 26) * ss(.05, .16, y)
    def torso(u, v): a = u * 2 * pi; y = lerp(.0, .412 - .165 * sd(a), v); return CU(a, y, .002 + crease(a, y) - .016 * ss(.84, 1, v))
    coat = sheet('coat', torso, LP(45), LP(13), 'coat', 'body', 'outfit', .005, back=False, hem=(0, 0, 0, 0)); add(coat)
    add(panel('stormflap', CU, -.13, .27, .000, lambda u: .400 - .012 * u, .006, .005, .005, 6, 14, 'coat', 'body', 'outfit', relief=lambda u, v, x, z: .0025 * sin(z * 60)))
    but = lambda r: revolve('button', [(r * .96, -.0030), (r, .0015), (r * .95, .0036), (r * .80, .0040), (r * .74, .0030), (r * .42, .0062), (.0004, .0072)], np.zeros(3), I3, 'silver', None, 'outfit', 12, dens=1.6)
    it = [(O, rv(R), 1.) for a, o in ((.205, .0125), (-.33, .0055)) for y in (.072, .146, .220, .322) for O, R in [frame(CU, a, y, o)]]; add(K.scatter('button', but(.0150), it, 'body'))      # 두 줄 은단추
    # ───── 어깨 덮개: 비를 흘리는 짧은 망토 깃
    D = M['mantle']
    def cape(u, v):
        a = lerp(.12, 2 * pi - .12, u); s_ = abs(sin(a)); t0 = .30 + .04 * cos(a); t1 = lerp(1.02, 1.30, s_ ** 1.4) + .05 * ss(.3, 1, cos(a)); t = lerp(t0, t1, v); return D(a, t, .021 + .006 * v + (.0045 * sin(a * 8 + 1) + .0025 * sin(a * 17 + v * 4)) * ss(.2, 1, v) - .010 * ss(-.55, -1, cos(a)) * v)
    cp = sheet('cape', cape, LP(49), np.r_[0, .10, .25, .42, .60, .78, .90, .97, 1], 'coat', 'body7', 'outfit', .006, back=True, hem=(1, 1, 0, 1)); add(cp)
    # ───── 견장: 오른쪽은 온전하고(탄띠 앞), 왼쪽은 발사대를 얹느라 뜯어내 단추 밑의 자투리와 실밥만 남았다. a 폭(m), y 목에서 어깨 끝으로 잰 길이(m)
    # 깃 밖으로 나온 곳부터 보이므로 거기에 단추가 오게 한다
    EP = lambda sg, a0: lambda a, y, o=0.: (lambda t: D(sg * a0 - sg * np.asarray(a, float) / (.225 * sin(t)), t, .0335 + .006 * ss(.05, .13, np.asarray(y, float)) + np.asarray(o, float)))(.66 + np.asarray(y, float) / .225); ER, EL_ = EP(1, 1.04), EP(-1, 1.02); S['ep'] = EL_
    def at_(F_, y, o): e = 1e-3; Y = unit(F_(0., y + e) - F_(0., y - e)); N = unit(F_(0., y, .03) - F_(0., y)); X = unit(np.cross(Y, N)); return F_(0., y, o), np.stack([X, Y, np.cross(X, Y)], 1)
    S['at_'] = at_; add(panel('epaul', ER, -.027, .027, lambda u: .017 * mid(u) ** 1.5, .140, .0, .0055, .0035, 5, 8, 'epaul', 'body7', 'outfit', dens=1.4), K.scatter('epbut', but(.0125), [(O, rv(R), 1.) for F_, y, o in ((ER, .036, .0055), (EL_, .036, .0062)) for O, R in [at_(F_, y, o)]], 'body7'))
    add(K.bricks('pip', [(O, R, (.036, .0095, .0042)) for y in (.082, .101) for O, R in [at_(ER, y, .0052)]], 'silver', 'body7', bev=.3)); g = np.random.default_rng(4); jag = lambda u: .060 + .009 * sin(u * 9 + 1) + .005 * sin(u * 31) + .003 * sin(u * 57 + 2)
    q = sheet('epscrap', lambda u, v: EL_((u - .5) * .052, .017 * mid(u) ** 1.5 * (1 - v) + jag(u) * v, .005 + .010 * v ** 2.2 * (.4 + .8 * u)), LP(15), np.array([0, .4, .75, 1.]), 'epaul', 'body7', 'outfit', .0045, back=True, dens=1.3, hem=(1, 1, 1, 0)); q = q if np.sum((q[0].V - D.c0) * q[0].N) > 0 else [flat_x(x) for x in q]; add(q)
    for i in range(10):
        e = i < 6; a, y = ((i - 2.5) * .0088, float(jag(.5 + (i - 2.5) * .17)) - .004) if e else ((i - 7.5) * .015, .130); L_ = g.uniform(.012, .026); da, dy = g.uniform(-.007, .007), (1 if e else -1) * L_
        add(loft(f'fray{i}', np.array([EL_(a, y, .010 * e), EL_(a + da * .3, y + dy * .35, .012 * e + .004), EL_(a + da, y + dy * .75, .007), EL_(a + da * 2.6, y + dy, .001 + .003 * g.uniform())]), lambda v: .0014 * (1 - .5 * v), 'thread', 'body7', 'outfit', 4, 7, dens=.6))
    # ───── 자락: 뒤 가운데를 크게 튼 두 갈래. 앞은 비스듬히 잘라 다리가 나온다
    def skirt(u, v):
        a = lerp(pi - (.035 + .50 * v ** 1.15), .50 + .62 * v ** 1.2, u); y1 = -.665 + .03 * cos(u * 2.4) + .010 * sin(u * 23) + .045 * u ** 3; y = lerp(.052, y1, v); d = .052 - y; k = lerp(.075, .150, ss(0, .5, u))
        r = CU.rad(a, np.maximum(y, -.08)) + .006 + .016 * ss(0, .10, d) + k * d ** 1.10 + d ** .85 * (.030 * sin(u * 2.6 * 2 * pi + .6) + .006 * sin(u * 6.1 * 2 * pi)) * ss(.03, .3, d); return np.stack([sin(a) * r, y, T.c(np.maximum(y, -.06))[1] + cos(a) * r], -1)
    vs = np.r_[0, .03, np.linspace(.10, .93, 11), .975, 1]; m = skirt(np.array([.5, .5]), np.array([0, 1.])); lo = skirt(LP(9), np.ones(9))[:, 1].min(); z = np.array([m[1][0], lo, m[1][2]]); TAILS.extend([('t0', 'pelvis', m[0], z), ('t1', 'pelvis', m[0] * [-1, 1, 1], z * [-1, 1, 1])]); assert m[0][0] > .11
    def out(q):
        """겉이 바깥을 보게. 뒤집혔으면 겉과 안을 맞바꾼다"""
        x = q[0]
        if np.sum((x.V - x.V * [0, 1, 0]) * x.N) < 0: i = q[1]; x.V, i.V = i.V.copy(), x.V.copy(); x.N, i.N = i.N.copy(), x.N.copy(); x.F, i.F = x.F[:, ::-1].copy(), i.F[:, ::-1].copy()
        return q
    q = out(sheet('skirt', skirt, LP(27), vs, 'coat', None, 'outfit', .008, back=True, dens=.95, hem=(1, 1, 0, 1))); r = [flip_x(x) for x in q]; share = lambda V: .32 + .36 * ss(-.16, .10, V[:, 2]); add(q, r); K.drape(b, q, TAILS[0], 'L', share); K.drape(b, r, TAILS[1], 'R', share)
    pair(out(sheet('peplum', lambda u, v: (lambda a, d: CU(a, .050 - d, .016 + .16 * d + .10 * d * sin(u * 5)))(lerp(.06, 1.35, u), v * (.250 - .045 * u)), LP(11), LP(7), 'coat', {'pelvis': .5, 'hipUL': .5}, 'outfit', .006, back=True, hem=(1, 1, 0, 1))))
    # ───── 깃: 목과 뒤통수를 감싸는 큰 깃. 위쪽은 머리를 따라 돈다
    def collar(u, v):
        a = lerp(.52, 2 * pi - .52, u); bk = .5 - .5 * cos(a); top = lerp(.520, .690, ss(.10, .80, bk)); y = lerp(.408, top, v); c_ = cos(a); rx = lerp(.128, .152, v) + .010 * sin(pi * v); rz = np.where(c_ > 0, lerp(.122, .176, v), lerp(.112, .142, v)); f = .0035 * sin(a * 9 + v * 3) * sin(pi * v) + .012 * ss(.80, 1, v)
        return np.stack([sin(a) * (rx + f), y, .004 + c_ * (rz + f)], -1)
    cl = out(sheet('collar', collar, LP(39), np.r_[0, .12, .28, .45, .62, .78, .90, .97, 1], 'coat', 'hood', 'hood', .010, back=True, hem=(1, 1, 0, 1))); add(cl)
    # ───── 가면: 두드려 휜 쇠판 한 장, 볼트로 붙인 네모 창틀, 관자놀이 돌쩌귀
    MR = np.array([[.476, .068, .104, .07], [.505, .079, .121, .08], [.545, .088, .133, .09], [.590, .094, .140, .10], [.635, .0965, .141, .10], [.680, .095, .136, .10], [.715, .088, .122, .098], [.742, .072, .096, .085], [.762, .046, .058, .055]]); ZC = .032; ix = np.arange(len(MR)) / (len(MR) - 1)
    def m0(a, y):
        q = spline(MR[:, 1:], np.interp(y, MR[:, 0], ix)); s_, k = sin(a), cos(a); n = 2.75; r = (abs(s_ / q[..., 0]) ** n + abs(k / np.where(k > 0, q[..., 1], q[..., 2])) ** n) ** (-1 / n); return np.stack([s_ * r, y, ZC + k * r], -1)
    def MS(a, y, o=0): a, y, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float), np.asarray(o, float)); e = 4e-3; n = unit(np.cross(m0(a + e, y) - m0(a - e, y), m0(a, y + e * .3) - m0(a, y - e * .3))); return m0(a, y) + n * (o * np.sign(np.sum(n * (m0(a, y) - [0, .60, ZC]), -1)))[..., None]
    dent = lambda u, v, x, z: .0030 * (fbm(np.stack([x, z, 0 * x], -1), 26, 2, 3) - .5) + .009 * ss(.09, .0, v) + .0020 * bump(v, .985, .03)
    add(mod('mask', shell('mask', MS, -1.60, 1.60, lambda u: .478 + .092 * mid(u) ** 2.2, lambda u: .752 - .060 * mid(u) ** 2.4, .004, .006, .005, 38, 22, 'iron', HD, relief=dent, dens=1.7)))
    wy, wh, wa = .642, .0215, .66; t = np.linspace(0, 2 * pi, 36, endpoint=False); sq = lambda x: np.sign(x) * abs(x) ** .38; p = MS(sq(cos(t)) * (wa + .035), wy + sq(sin(t)) * (wh + .006), .011); add(sweep('winframe', p, [(-.0085, -.008), (-.0085, .0035), (-.0055, .0065), (.0055, .0065), (.0085, .0035), (.0085, -.008)], 'ironl', HD, 'mask', up=MS(sq(cos(t)) * (wa + .035), wy + sq(sin(t)) * (wh + .006), .05) - p, closed=True, dens=1.5))
    add(panel('visor', MS, -wa, wa, wy - wh, wy + wh, .0098, .002, .002, 16, 3, 'visor', HD, 'mask', dens=2.2))
    ec = MS(1.46, .655, .006); en = unit(MS(1.46, .655, .05) - ec); pair(revolve('pivot', [(.0225, -.008), (.0225, .003), (.019, .006), (.013, .006), (.012, .015), (.009, .018), (.0004, .018)], ec, axes(en), 'ironl', HD, 'mask', 14, dens=1.3))
    SK = M['skull']; lim = lambda a: lerp(1.05, 1.95, ss(.2, 1.3, abs(np.mod(a + pi, 2 * pi) - pi)))
    add(turn(sheet('cap', lambda u, v: SK(u * 2 * pi, v * lim(u * 2 * pi) + .001, .0075), LP(29), LP(11), 'cap', HD, 'hood', back=False, hem=(0, 0, 0, 0), dens=1.1)[0], np.array([0, .655, .035])))
    # ───── 멜빵: 이미 만든 외투 겉에 투영해 얹는다
    tree = bvh(np.concatenate([coat[0].V, cp[0].V]), np.concatenate([coat[0].F, cp[0].F + len(coat[0].V)])); S['skin'] = tree
    def lay(pts, off, n=30):
        q = spline(np.asarray(pts, float), LP(n)); c = np.stack([q[:, 0] * .55, np.minimum(q[:, 1], .30), 0 * q[:, 0] + .01], -1); d = unit(q - c); X = []
        for x, d_ in zip(c, d): h = tree.ray_cast(Vector(x + d_ * .5), Vector(-d_), .5); X.append(np.array(h[0]))
        X = blur(np.array(X), 0, 1.1); return X + d * off, d
    for nm, pts, w in (('sling', [[.085, .055, .2], [.105, .17, .2], [.118, .29, .2], [.120, .39, .12], [.112, .47, .02], [.098, .46, -.08], [.080, .38, -.2], [.066, .27, -.2], [.060, .14, -.2]], .040),):
        p, d = lay(pts, .0035, 34); pair(sweep(nm, p, flat(w, .0065), 'strap', 'body7', 'outfit', up=d, dens=1.1)); S[nm] = p
    a = np.linspace(-1.75, 1.75, 34); p = CU(a, .262 + .012 * cos(a * 2), .010 + .010 * ss(.45, .2, abs(a))); add(sweep('chest', p, flat(.036, .0065), 'strap', CH, 'outfit', up=CU(a, .262, .06) - CU(a, .262, .01), dens=1.1))
    L_ = [x for x in P if x.name in ('sling', 'chest', 'button') or x is cp[0] or x is coat[0]]; of_ = np.cumsum([0] + [len(x.V) for x in L_]); O, R = seat(bvh(np.concatenate([x.V for x in L_]), np.concatenate([x.F + o for x, o in zip(L_, of_)])), [.116, .334, .16], [.45, .05, 1.], BR); add(badge('badge', O + R[:, 2] * BR * .17, R, BR, CH, 'badge', cut=True, dens=2.4))      # 가죽 받침째 멜빵에 박은 은배지. 칼로 그었다
    O, R = frame(CU, -.14, .270, .023); add(K.bricks('lock', [(O, R, (.066, .052, .012))], 'steelw', CH, bev=.22, dens=1.4))
    a = np.linspace(0, 2 * pi, 40, endpoint=False); p = CU(a, .040 + 0 * a, .018); add(sweep('belt', p, rbar(.062, .010, .3, 1), 'strap', PV, 'outfit', up=CU(a, .040 + 0 * a, .05) - p, closed=True, dens=1.05)); O, R = frame(CU, .02, .040, .026); add(K.bricks('buckle', [(O, R, (.080, .070, .010))], 'steelw', PV, dens=1.4))
    G = M['thigh']; KK = M['shin']; a = np.linspace(0, 2 * pi, 24, endpoint=False)
    pair(mod('legs', panel('kneepad', KK, -.95, 1.15, lambda u: -.082 + .030 * mid(u) ** 2, lambda u: .078 - .026 * mid(u) ** 2, .016, .006, .005, 12, 9, 'leather', {'knHL': 1}, 'legs', crown=.010, relief=lambda u, v, x, z: .003 * bump(v, .5, .06) * sin(pi * u))))
    for i, y in enumerate((-.120, -.215)): p = G(a, 0 * a + y + .012 * cos(a), .017); pair(sweep(f'thighstrap{i}', p, flat(.030, .006), 'strap', {'hipL': 1}, 'legs', up=G(a, 0 * a + y, .06) - G(a, 0 * a + y, .017), closed=True, dens=.9)); O, R = frame(G, .55, y + .010, .023); pair(mod('legs', K.bricks(f'thighbuck{i}', [(O, R, (.030, .040, .007))], 'rustl', {'hipL': 1})))
    # 허리: 주머니 셋과 부두 등불
    fat = lambda dp: lambda u, v, x, z: dp * sin(pi * clamp(u * .92 + .04)) ** .42 * sin(pi * clamp(v * .9 + .05)) ** .42
    for i, (a_, w, h) in enumerate(((.78, .070, .086), (-.80, .060, .074), (2.02, .066, .080))):
        da = w / .40; y = .022; PW = {'pelvis': .85, 'hipU' + ('L' if a_ > 0 else 'R'): .15}; add(panel(f'pouch{i}', CU, a_ - da, a_ + da, y - h, y, .022, .004, .004, 7, 6, 'leather', PW, 'outfit', relief=fat(.026), gap=.014), panel(f'pouchf{i}', CU, a_ - da * 1.07, a_ + da * 1.07, lambda u, y=y, h=h: y - h * .52 - .010 * sin(pi * u), y + .010, .0275, .003, .003, 7, 4, 'leather', PW, 'outfit', relief=lambda u, v, x, z: .027 * sin(pi * clamp(u * .92 + .04)) ** .42 * (1 - .9 * ss(.6, 1, v))))
    lp = np.array([-.262, .020, -.118]); EXTRA.append(('lamp', 'pelvis', lp)); LW = {'lamp': 1}; lo_ = lp - [0, .098, 0]
    add(revolve('lampbase', [(.0004, -.004), (.024, -.004), (.027, .000), (.027, .008), (.022, .012), (.018, .013)], lo_, I3, 'rustl', LW, 'outfit', 14), revolve('lampglass', [(.0185, .012), (.0205, .024), (.0205, .042), (.0175, .054)], lo_, I3, 'lampg', LW, 'outfit', 14), revolve('lampcap', [(.018, .052), (.0265, .054), (.0255, .059), (.016, .068), (.009, .072), (.009, .079), (.0004, .080)], lo_, I3, 'rustl', LW, 'outfit', 14))
    for i in range(4): t = i * pi / 2 + pi / 4; q = lo_ + np.array([sin(t), 0, cos(t)]) * .0225; add(sweep(f'lampbar{i}', q + np.array([[0, y, 0] for y in (.004, .022, .040, .056)]), rbar(.0045, .0035, .3, 1), 'rustl', LW, 'outfit', up=np.repeat([[sin(t), 0, cos(t)]], 4, 0), dens=.7))
    add(mod('outfit', ring('lampring', lp - [0, .010, 0], np.stack([[1., 0, 0], [0, 1., 0], [0, 0, 1.]], 1), .0125, .0022, 'steelw', LW, 'outfit', 14, 5))); O, R = frame(CU, -2.0, .040, .020); add(K.bricks('lamphook', [(O, R, (.018, .044, .008))], 'rustl', PV), loft('lamparm', [O + R[:, 1] * .012, O + R[:, 2] * .030 + R[:, 1] * .010, lp + [0, .006, 0], lp - [0, .002, 0]], .0042, 'rustl', PV, 'outfit', 7, 9))
    # 왼쪽 뒤허리의 수갑
    O, R = frame(CU, 2.50, .034, .018); n_ = unit(R[:, 2] + [0, .30, 0]); fr = lambda z, x: (lambda s_: np.stack([s_, np.cross(z, s_), z], 1))(unit(np.asarray(x, float) - (np.asarray(x, float) @ z) * z)); c1, c2 = CU(2.52, -.016, .044), CU(2.36, -.040, .060); z2 = unit(n_ + R[:, 0] * .45); q = [K.bricks('cuffhook', [(O, R, (.016, .050, .010))], 'rustl', PV, bev=.3)]
    for i, (c, z) in enumerate(((c1, n_), (c2, z2))): f = fr(z, R[:, 0]); q += [ring(f'cuff{i}', c, f, .0300, .0046, 'silver', PV, 'outfit', 18, 5), ring(f'cuffb{i}', c + z * .0065, f, .0300, .0030, 'silver', PV, 'outfit', 18, 4), K.bricks(f'cufflk{i}', [(c + f[:, 1] * .031 * (1 - 2 * i) - z * .004, f, (.026, .017, .013))], 'silver', PV, bev=.25)]
    add(q, K.links('cuffch', lambda t: np.outer(1 - t, c1 - [0, .030, 0]) + np.outer(t, c2 + [0, .026, 0]) - np.outer(sin(pi * t), [0, .010, 0]) + np.outer(sin(pi * t), n_ * .014), lambda t: np.repeat(n_[None], len(t), 0), .014, PV, .9, mat='silver'))
    # 가면 머리띠: 뒤통수를 도는 가죽띠
    a = np.linspace(1.62, 2 * pi - 1.62, 17); f_ = lambda o: np.stack([sin(a) * (.0905 + o), .672 + .030 * ss(1.6, 3.1, pi - abs(a - pi) + 0 * a) * 0 + .020 * sin((a - 1.62) / (2 * pi - 3.24) * pi), .034 + cos(a) * (.098 + o)], -1); add(sweep('headband', f_(.0), flat(.026, .004), 'strap', HD, 'hood', up=f_(.03) - f_(.0), dens=1.1))
    engines(b, K, P, add, pair, CU); gun(b, K, P, add, pair, skin); launcher(b, K, P, add, pair); arms(b, K, P, add, pair, pairw); boots(b, K, P, add, pair)
    pairw(K.cull(S['sleeve'], [x for x in P if x.name == 'gaunt'], .05), S['trouser'], K.cull(S['vest'], [coat[0], cp[0]], .06))
    # 머리가 가면을 뚫지 않는지 확인
    hd = bvh(b.V, b.T[(b.V[b.T][:, :, 1] > .50).all(1)]); mn = min((hd.find_nearest(Vector(x))[3] * (1 if (x - np.array(hd.find_nearest(Vector(x))[0])) @ np.array(hd.find_nearest(Vector(x))[1]) > 0 else -1), q.name) for q in P if q.name in ('mask', 'visor', 'cap') for x in q.V[::3]); print('가면과 머리 사이 최소', mn); S['gap'] = mn
    for k, (bn, p, d) in SITES.items(): print('자리', k, bn, np.round((np.asarray(p) - B[bn].p) @ B[bn].R, 3), '방향', np.round(np.asarray(d) @ B[bn].R, 2))
    K.tally(P); b.worn = P; finish.b = b; return P

def engines(b, K, P, add, pair, CU):
    """등: 추진기 한 쌍, 증기 배기관, 탄약통, 줄 감개, 연료통, 받침틀"""
    from bosskit import axes, frame, ring, rod, rv
    CH = {'chest': 1}; BK = np.array([[-1., 0, 0], [0, 1, 0], [0, 0, -1]]); RX = axes([1, 0, 0]); A = lambda *q: mod('armor', *q)
    add(shell('backpad', CU, pi - .95, pi + .95, .110, lambda u: .420 - .03 * mid(u) ** 2, .010, .010, .008, 14, 8, 'leather', CH, dens=.8))
    # 받침틀: 세로 기둥 둘, 가로 팔 셋
    ZB = -.166; pair(A(K.bricks('rail', [(np.array([.052, .285, ZB + .010]), BK, (.026, .290, .022))], 'rust', CH)))
    for i, (y, w) in enumerate(((.415, .300), (.300, .330), (.165, .190))): add(A(K.bricks(f'cross{i}', [(np.array([0, y, ZB - .004]), BK, (w, .030, .020))], 'rust', CH)))
    # 추진기: 어뢰 엔진을 잘라 만든 원통. 축은 거의 곧고 분사구만 뒤로 꺾는다
    O = np.array([.180, .250, -.264]); up = unit(np.array([.030, 1., .012])); R = axes(up); d = unit(np.array([0, -.955, -.295])); Rn = axes(d); at = lambda h, r=0., t=0.: O + up * h + (R[:, 0] * sin(t) + R[:, 2] * cos(t)) * r; rad_ = lambda t: R[:, 0] * sin(t) + R[:, 2] * cos(t)
    rev = lambda nm, prof, mt, n=30, dn=1.2, o=O, r=R: revolve(nm, prof, o, r, mt, CH, 'armor', n, dens=dn)
    S['axis'] = (O, up); pair(rev('hullA', [(.040, -.004), (.064, 0), (.070, .006), (.0735, .020), (.0735, .050), (.071, .055), (.058, .056)], 'hull'), rev('stage', [(.0585, .052), (.0585, .100)], 'ember', 22, .6), rev('hullB', [(.058, .098), (.071, .099), (.0745, .104), (.0755, .130), (.0750, .168), (.0735, .186), (.0690, .202), (.0675, .212), (.0690, .224), (.0745, .236), (.0765, .242), (.0750, .247), (.0700, .245), (.0625, .234), (.0600, .218), (.0590, .204)], 'hull'))
    for i, h in enumerate((.050, .104)): pair(rev(f'hoop{i}', [(.070, h - .006), (.0800, h - .0055), (.0812, h - .0040), (.0812, h + .0040), (.0800, h + .0055), (.070, h + .006)], 'rustl')); t = (np.arange(12) + .5) / 12 * 2 * pi; pair(A(K.studs(f'hbolt{i}', np.array([at(h + (.0055 if i else -.0055), .0762, x) for x in t]), np.array([up * (1 if i else -1)] * 12), .0040, 'steelw', CH, 'nut')))
    th = np.arange(16) / 16 * 2 * pi; pair(A(K.bricks('vane', [(at(.077, .057, t), np.stack([np.cross(up, rad_(t)), up, rad_(t)], 1), (.0040, .046, .0165)) for t in th], 'steelw', CH, bev=.1)))
    pair(rev('hoop2', [(.0735, .162), (.0790, .163), (.0800, .166), (.0800, .178), (.0785, .181), (.070, .182)], 'strapiron')); pair(A(K.bricks('hlug', [(at(.172, .076, 3.55), np.stack([np.cross(up, rad_(3.55)), up, rad_(3.55)], 1), (.026, .022, .016))], 'rustl', CH, bev=.25)))
    pair(rev('fanhub', [(.0595, .204), (.024, .206), (.020, .220), (.011, .236), (.0004, .242)], 'dark', 14, 1.)); th = np.arange(11) / 11 * 2 * pi; blade_ = lambda t: np.stack([rad_(t), unit(np.cross(up, rad_(t)) * .75 + up * .66), np.cross(rad_(t), unit(np.cross(up, rad_(t)) * .75 + up * .66))], 1); pair(A(K.bricks('fan', [(at(.217, .040, t), blade_(t), (.041, .024, .0025)) for t in th], 'steelw', CH)))
    for i, (t0, r0) in enumerate(((2.55, .0070), (2.85, .0050), (4.05, .0060))): t = t0; pair(A(loft(f'bypass{i}', [at(.028, .070, t), at(.030, .084, t), at(.060, .0885, t), at(.105, .0885, t + .05), at(.140, .086, t + .12), at(.150, .072, t + .14)], r0, 'pipe', CH, 'armor', 8, 14, up=rad_(t))))
    q = at(.052, .086, pi + .46) * [-1, 1, 1]; z = unit(rad_(pi + .46) * [-1, 1, 1]); y_ = unit(-d - (-d @ z) * z); add(ticket('tagA', q, np.stack([np.cross(y_, z), y_, z], 1), CH, 'armor', .052, .082, .006))
    # 덮개: 순찰차 문짝을 잘라 두 추진기 뒤에 휘어 붙였다. 가운데는 평평하고 양 끝은 원통을 감싼다. 하늘에서 내려다보는 카메라 쪽으로 조금 눕혔다
    def CV(a, y, o=0.):
        a, y, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float), np.asarray(o, float)); t = clamp((abs(a) - .180) / .106, 0, 1.4); r = .106 + o; return np.stack([np.sign(a) * (np.minimum(abs(a), .180) + sin(t) * r), y, -.264 - cos(t) * r + .10 * (y - .43)], -1)
    ed = lambda u: np.minimum(u, 1 - u); lo = lambda u: .322 + .026 * ss(.085, .0, ed(u)) + .0022 * sin(u * 41) * sin(u * 17 + 1); hi = lambda u: .540 - .034 * ss(.10, .0, ed(u))
    add(shell('cover', CV, -.262, .262, lo, hi, .0, .0055, .004, 26, 6, 'cover', CH, dens=1.75, relief=lambda u, v, x, z: .0035 * (bump(v, 0, .055) + bump(v, 1, .055)) - .007 * bump(u, .87, .055) * bump(v, .30, .22) - .003 * bump(u, .30, .10) * bump(v, .85, .2) + .0016 * sin(u * 9 + 1) * sin(pi * v)))
    for i, (h, r) in enumerate(((.108, .078), (.172, .076))): pair(A(K.bricks(f'stay{i}', [(at(h, r, pi), np.stack([-rad_(pi / 2), up, rad_(pi)], 1), (.034, .016, .030))], 'rust', CH)))
    q = np.array([(-.234, .366), (-.234, .496), (-.004, .337), (.004, .528), (.234, .366), (.234, .496)]); p = CV(q[:, 0], q[:, 1], .006); d_ = CV(q[:, 0], q[:, 1], .03) - p; add(A(K.studs('cbolt', p, d_, .0085, 'steelw', CH, 'nut'), [revolve(f'cwash{i}', [(.0145, -.004), (.0145, .001), (.0130, .0022), (.0070, .0022)], z, axes(e), 'rustl', CH, 'armor', 12) for i, (z, e) in enumerate(zip(p, d_))]))
    # 분사구: 겹친 꽃잎 바깥, 달아오른 안쪽
    N0 = O - up * .002; pair(A(revolve('bell', [(.046, -.010), (.060, .000), (.062, .010), (.052, .018), (.053, .026), (.062, .050), (.0705, .078), (.0728, .083), (.0692, .085), (.0660, .082)], N0, Rn, 'scorch', CH, 'armor', 28, dens=1.3)))
    pair(A(inside(revolve('burn', [(.0662, .083), (.0600, .064), (.0510, .043), (.0400, .026)], N0, Rn, 'burn', CH, 'armor', 28, dens=1.2)), revolve('core', [(.0400, .026), (.028, .030), (.018, .044), (.0004, .058)], N0, Rn, 'burn', CH, 'armor', 20)))
    SITES['등 분사구 L'] = ('chest', N0 + d * .084, d); SITES['등 분사구 R'] = ('chest', (N0 + d * .084) * [-1, 1, 1], d * [-1, 1, 1])
    for i, t in enumerate((2.75, 3.60)): pair(A(piston(f'gimbal{i}', at(.044, .086, t), N0 + d * .052 + unit(rad_(t) - d * (rad_(t) @ d)) * .0715, .0058, CH, 'armor')))
    # 증기 배기관: 게임이 (±.12, .3, -.25) 에서 김을 뿜는다
    e = np.array([.120, .540, -.250]); p = np.array([[.052, .360, -.205], [.062, .420, -.232], [.088, .485, -.244], e]); pair(A(loft('stack', p, lambda v: .0150 + .0045 * ss(.80, .95, v), 'scorch', CH, 'armor', 12, 10, up=(0, 0, 1)))); Re = along(p[2], e)
    pair(A(inside(revolve('stackin', [(.0195, .000), (.0165, .001), (.0150, -.012), (.0004, -.016)], e, Re, 'dark', CH, 'armor', 12)), revolve('stackrim', [(.0185, -.012), (.0235, -.010), (.0235, .000), (.0190, .002)], e, Re, 'rust', CH, 'armor', 14)))
    SITES['증기 L'] = ('chest', e, Re[:, 1])
    # 가운데 기둥: 탄약통, 감개, 연료통
    add(A(crate('ammobox', [0, .438, ZB - .004], BK, (.112, .092, .086), 'hull', CH, 'armor', faces='fdlr'), crate('ammolid', [0, .484, ZB], BK, (.122, .016, .096), 'rust', CH, 'armor', faces='fudlr', nu=2, nv=1), K.bricks('latch', [(np.array([x, .474, ZB - .092]), BK, (.012, .030, .006)) for x in (-.034, .034)], 'steelw', CH)))
    c = np.array([0, .312, -.232]); w = .040; add(A(revolve('drum', [(.032 + .0040 * (k % 2), -w + 2 * w * k / 20) for k in range(21)], c, RX, 'cable', CH, 'armor', 18))); f = A(revolve('flange', [(.030, -.001), (.050, -.001), (.053, .002), (.053, .007), (.050, .009), (.020, .009), (.017, .016), (.0004, .016)], c + [w, 0, 0], RX, 'rustl', CH, 'armor', 22, dens=1.2)); pair(f)
    c = np.array([0, .205, -.222]); pair(A(revolve('tank', [(.0440, 0), (.0440, .040), (.0425, .062), (.034, .078), (.018, .086), (.0004, .088)], c, RX, 'hull', CH, 'armor', 20, dens=1.1))); pair(A(revolve('tankband', [(.0435, -.007), (.0480, -.006), (.0480, .006), (.0435, .007)], c + [.036, 0, 0], RX, 'strapiron', CH, 'armor', 20)))
    for i, q in enumerate(([[.070, .222, -.250], [.090, .262, -.300], [.106, .300, -.318], [.128, .318, -.310]], [[.050, .175, -.250], [.085, .160, -.275], [.105, .200, -.300], [.122, .262, -.306]])): pair(A(loft(f'feed{i}', q, .0085, 'pipe', CH, 'armor', 9, 12, up=(0, 0, 1))))

def gun(b, K, P, add, pair, skin):
    """오른 팔뚝의 네 총열 기관포와 탄띠. 왼팔 치수로 만들어 오른쪽에만 단다"""
    from bosskit import axes, rod
    B = b.B; E = B['elL']; RF = E.R; EL = {'elL': 1}; L = lambda x, y, z: E.p + RF @ np.array([x, y, z], float); G = RF @ np.diag([1., -1, -1]); cx, cz = .078, .010; O = L(cx, 0, cz); SP = {'spinL': 1}; q = []
    SR = np.stack([RF[:, 2], RF[:, 1], RF[:, 0]], 1); SR = SR * [1, 1, 1] if np.linalg.det(SR) > 0 else SR * [-1, 1, 1]                                                # 팔뚝 위의 상자 틀(옆, 위=팔꿈치 쪽, 바깥)
    q += crate('breech', L(cx - .036, -.085, cz), SR, (.066, .118, .062), 'hull', EL, 'arms', th=.007, bev=.007), K.bricks('breechcap', [(L(cx - .030, -.020, cz), SR, (.052, .020, .048))], 'rust', EL, bev=.25), K.bricks('cradle', [(L(.040, -.105, cz), SR, (.050, .170, .022))], 'rust', EL), K.bricks('feedlip', [(L(cx + .024, -.048, cz), SR, (.044, .034, .014))], 'rustl', EL, bev=.3), K.bricks('rib', [(L(cx + .026, y, cz), SR, (.058, .008, .005)) for y in (-.082, -.100, -.118)], 'rust', EL), [loft('charger', [L(cx - .004, -.120, cz + .030), L(cx - .004, -.120, cz + .046), L(cx - .004, -.120, cz + .058)], lambda v: .0042 + .0030 * ss(.5, .7, v), 'steelw', EL, 'arms', 8, 6, up=RF[:, 1])]
    q += revolve('collarg', [(.026, .140), (.0335, .142), (.0335, .156), (.029, .161), (.0004, .161)], O, G, 'rust', EL, 'arms', 20),
    off = [(sx * .0138, sz * .0138) for sx, sz in ((1, 1), (1, -1), (-1, -1), (-1, 1))]; y1 = .348
    brl = revolve('barrel', [(.0105, .155), (.0105, .218), (.0078, .224), (.0070, .290), (.0068, y1 - .034), (.0098, y1 - .031), (.0104, y1 - .020), (.0098, y1 - .018), (.0098, y1 - .013), (.0106, y1 - .011), (.0106, y1), (.0082, y1), (.0050, y1 - .016), (.0004, y1 - .020)], np.zeros(3), np.eye(3), 'gunm', SP, 'arms', 12, dens=1.3)
    q += K.scatter('barrel', brl, [(O + RF[:, 0] * x + RF[:, 2] * z, G, 1.) for x, z in off]),
    for i, (h, r) in enumerate(((.226, .0265), (.290, .0240))): q += revolve(f'clamp{i}', [(.004, h - .006), (r, h - .006), (r + .0015, h - .004), (r + .0015, h + .004), (r, h + .006), (.004, h + .006)], O, G, 'rustl', SP, 'arms', 18),
    q += revolve('spindle', [(.0055, .155), (.0055, y1 - .050), (.0004, y1 - .045)], O, G, 'gunm', SP, 'arms', 8),
    q += [mod('arms', ticket('tagG', L(cx - .002, -.040, cz - .035), np.stack([-RF[:, 0], RF[:, 1], -RF[:, 2]], 1), EL, 'arms', .038, .060))]; q = flat_(q)
    F = b.M['farm']
    for i, y in enumerate((-.055, -.150)):
        a = np.linspace(0, 2 * pi, 20, endpoint=False); p = F(a, 0 * a + y, .021); q.append(sweep(f'gclamp{i}', p, flat(.020, .006), 'rust', EL, 'arms', up=F(a, 0 * a + y, .06) - p, closed=True))
    # 탄띠: 탄약통 → 어깨 뒤 → 위팔 바깥 → 팔꿈치 옆 → 급탄구. 마디마다 가중치가 하나라 찌그러지지 않는다
    U = B['shL']; pu = lambda x, y, z: U.p + U.R @ np.array([x, y, z], float)
    path = np.array([[.045, .470, -.205], [.085, .508, -.185], [.135, .522, -.135], [.185, .520, -.080], pu(.045, .085, -.035), pu(.098, .005, -.020), pu(.100, -.080, -.012), pu(.094, -.170, -.006), pu(.092, -.250, .000), L(.096, -.005, .002), L(.098, -.046, .008)])
    t = LP(300); X = spline(path, t); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; n = int(s[-1] / .0165); tt = np.interp((np.arange(n) + .5) / n * s[-1], s, t); C = spline(path, tt); D = unit(spline(path, clamp(tt + .01)) - spline(path, clamp(tt - .01))); ref = np.stack([lerp(np.array([0, 1., 0]), U.R[:, 0], ss(.25, .50, x)) for x in tt]); N = unit(ref - np.sum(ref * D, -1, keepdims=True) * D); Sd = np.cross(D, N)
    base = revolve('round', [(.0004, -.026), (.0068, -.026), (.0068, .010), (.0050, .016), (.0045, .024), (.0004, .034)], np.zeros(3), np.eye(3), 'brass', None, 'arms', 7, dens=1.3); link = K.bricks('link', [(np.array([0, 0, 0.]), np.eye(3), (.0135, .020, .0095))], 'gunm', None)
    it = [(c, np.stack([np.cross(s_, nn), s_, nn], 1), 1.) for c, s_, nn in zip(C, Sd, N)]
    Wn = np.zeros((n, len(b.names))); y_ = tt * (len(path) - 1)                                                # 길의 번호로 뼈를 나눈다
    for i, y in enumerate(y_):
        w = {'chest': 1 - ss(2.2, 3.6, y), 'clL': ss(2.2, 3.6, y) - ss(3.6, 5.2, y), 'shUL': ss(3.6, 5.2, y) - ss(5.5, 7.5, y), 'shL': ss(5.5, 7.5, y) - ss(7.7, 8.7, y), 'elHL': ss(7.7, 8.7, y) - ss(8.7, 9.5, y), 'elL': ss(8.7, 9.5, y)}
        for k, v in w.items(): Wn[i, b.ix[k]] = v
    for p in (base, link): x = K.scatter('belt_' + p.name, p, it, W={}); x.W = np.repeat(Wn, len(p.V), 0); x.mod = 'arms'; y = skin.flip(x, b); y.mirror = None; y.split = False; P.append(y)
    EXTRA.append(('spinA', 'elR', O * [-1, 1, 1], np.stack([-RF[:, 0] * [-1, 1, 1], np.cross(-RF[:, 1] * [-1, 1, 1], -RF[:, 0] * [-1, 1, 1]), -RF[:, 1] * [-1, 1, 1]], 1)))      # 지역 Z = 총열 방향. 돌리면 총열 묶음이 돈다
    q = K.other(mod('arms', q))
    for x in q:
        if 'spinR' in x.W: x.W = {'spinA': 1}
    P.extend(q); z = L(cx, -y1, cz); SITES['기관포 총구'] = ('elR', z * [-1, 1, 1], -RF[:, 1] * [-1, 1, 1])

def launcher(b, K, P, add, pair):
    """왼 어깨의 여섯 발 유도탄 발사대"""
    from bosskit import axes, frame
    CL = {'clL': 1}; th = np.radians(7); f = np.array([0, sin(th), cos(th)]); u = np.array([0, cos(th), -sin(th)]); R = np.stack([[1., 0, 0], u, f], 1); C = np.array([.252, .566, -.045]); w, h, d = .148, .098, .180; at = lambda x, y, z: C + R @ np.array([x, y, z], float); A = lambda *q: mod('hood', *q)      # hood 묶음은 1인칭에서 숨는다: 발사대가 눈 옆이라 화면 모서리를 가린다
    add(A(crate('rack', at(0, 0, -d / 2), R, (w, h, d), 'hull', CL, 'armor', th=.006, bev=.005, faces='fbudlr', nu=3, nv=3), crate('hood', at(0, h / 2 + .002, d / 2 - .020), np.stack([[1., 0, 0], f, -u], 1) * [1, 1, -1] if False else np.stack([[-1., 0, 0], f, u], 1), (w + .010, .062, .007), 'rust', CL, 'armor', th=.003, bev=.003, faces='fbudlr', nu=2, nv=1), K.bricks('rackrib', [(at(sx * w / 2, 0, z), np.stack([[0, 0, 0] + f * -sx, u, [sx * 1., 0, 0]], 1), (.012, h * .98, .006)) for sx in (-1, 1) for z in (-.050, .020)], 'rust', CL)))
    rf = axes(f); rb = axes(-f); xs = [(x * .0455, y * .0445) for y in (.5, -.5) for x in (-1, 0, 1)]
    tube = revolve('tube', [(.0215, -.002), (.0215, .010), (.0200, .013), (.0180, .013), (.0170, .010), (.0165, -.004)], np.zeros(3), np.eye(3), 'rustl', CL, 'armor', 14, dens=1.2); add(A(K.scatter('tube', tube, [(at(x, y, d / 2), rf, 1.) for x, y in xs])))
    nose = revolve('nose', [(.0168, -.002), (.0150, .003), (.0115, .011), (.0060, .018), (.0004, .021)], np.zeros(3), np.eye(3), 'warhead', CL, 'armor', 12, dens=1.2); hole = revolve('hole', [(.0168, .001), (.0004, .001)], np.zeros(3), np.eye(3), 'dark', CL, 'armor', 10); cap_ = revolve('lidc', [(.0215, .010), (.0215, .016), (.0190, .019), (.0060, .019), (.0050, .023), (.0004, .023)], np.zeros(3), np.eye(3), 'rust', CL, 'armor', 14)
    add(A(K.scatter('nose', nose, [(at(*xs[i], d / 2), rf, 1.) for i in (0, 2, 3, 4)]), K.scatter('hole', hole, [(at(*xs[1], d / 2), rf, 1.)]), K.scatter('lidc', cap_, [(at(*xs[5], d / 2), rf, 1.)])))
    vent = revolve('vent', [(.0185, -.002), (.0185, .008), (.0160, .010), (.0135, .008), (.0125, .000), (.0004, -.001)], np.zeros(3), np.eye(3), 'scorch', CL, 'armor', 12); add(A(K.scatter('vent', vent, [(at(x, y, -d / 2 - .005), rb, 1.) for x, y in xs])))
    add(ticket('tagB', at(w / 2 + .006, -.016, -.052), np.stack([-f, u, [1., 0, 0]], 1), CL, 'hood', .046, .072, .010))
    # 어깨 받침: 가죽 덧댄 쇠 안장, 짧은 기둥, 겨드랑이로 도는 띠
    SH = b.M['shoulder']; SW = {'clL': .75, 'shUL': .25}
    for i, (t0, t1, o) in enumerate(((.98, .60, .020), (.66, .28, .025), (.34, .02, .031))): w_ = pi if i == 2 else 2.2; add(mod('armor', panel(f'saddle{i}', SH, -w_, w_, t0, t1, o, .006, .004, 20 if i < 2 else 18, 4, 'rust' if i != 1 else 'hull', SW, gap=.012 if i < 2 else .0)))
    e = at(-.01, -h / 2 + .002, -.004); g = e * [1, 0, 1] + [.004, .418, 0]; ax = unit(e - g); xx = unit(np.array([1., 0, 0]) - ax * ax[0]); PR = np.stack([xx, ax, np.cross(xx, ax)], 1); ln = np.linalg.norm(e - g)      # 어깨에 박힌 받침 기둥
    add(A(K.bricks('post', [((g + e) / 2, PR, (.036, ln, .044))], 'hull', CL, bev=.12), K.bricks('gusset', [((g + e) / 2 + PR[:, 2] * z, PR, (.054, ln, .007)) for z in (-.026, .026)], 'rust', CL), K.bricks('turnt', [(at(-.01, -h / 2 - .008, .0), np.stack([[1., 0, 0], -f, u], 1), (.078, .110, .012))], 'rust', CL)))
    SITES['유도탄 발사대 앞면'] = ('clL', at(0, 0, d / 2 + .013), f)

def arms(b, K, P, add, pair, pairw):
    """고무 장갑, 팔꿈치까지 오는 목, 왼 팔뚝의 줄 발사기와 계기판"""
    from bosskit import axes, frame
    B, F = b.B, b.M['farm']; E = B['elL']; RF = E.R; EL = {'elL': 1}; o_ = pi / 2; L = lambda x, y, z: E.p + RF @ np.array([x, y, z], float); G = RF @ np.diag([1., -1, -1])
    pairw(mod('arms', K.mitts(b, .0045, .45, 'glove')[0])); ft = lambda a: -.022 - .045 * bump(np.mod(a + pi, 2 * pi) - pi, -.25, .9)
    def gaunt(u, v): a = u * 2 * pi - o_; y = lerp(-.268, ft(a), v); return F(a, y, lerp(.0075, .0170, ss(0, .7, v)) + .0022 * sin(v * 40 + 2 * sin(a)) * ss(.0, .15, v) * ss(.9, .7, v) + .006 * ss(.86, .93, v) - .016 * ss(.965, 1, v))
    pairw(turn(sheet('gaunt', gaunt, LP(25), np.r_[0, .06, np.linspace(.13, .82, 9), .88, .93, .97, 1], 'gaunt', K.mixw(b, {'elL': .45, 'wrL': .55}, EL, lambda v: ss(0, .28, v)), 'arms', .004, back=False, hem=(0, 0, 0, 0))[0], E.p + RF @ [0, -.15, 0]))
    # 줄 발사기: 손등 쪽 짧은 관, 앞에 접힌 갈고리
    x, z = .072, -.004; O = L(x, 0, z); q = [revolve('ctube', [(.0004, .030), (.019, .030), (.023, .036), (.023, .060), (.0205, .064), (.0205, .150), (.0240, .154), (.0240, .172), (.0200, .176), (.0165, .205), (.0190, .208), (.0190, .222), (.0145, .222), (.0135, .200), (.0004, .198)], O, G, 'hull', EL, 'arms', 18, dens=1.3), revolve('cspear', [(.0075, .195), (.0075, .238), (.0100, .241), (.0065, .252), (.0004, .272)], O, G, 'gunm', EL, 'arms', 10)]
    for i in range(3): t = i / 3 * 2 * pi + .5; dr = RF[:, 0] * sin(t) + RF[:, 2] * cos(t); q.append(loft(f'claw{i}', [O - RF[:, 1] * .246 + dr * .004, O - RF[:, 1] * .240 + dr * .014, O - RF[:, 1] * .224 + dr * .0205, O - RF[:, 1] * .208 + dr * .0225], lambda v: .0042 * (1 - .75 * v), 'gunm', EL, 'arms', 6, 5, up=np.cross(dr, RF[:, 1])))
    c = L(x + .010, -.072, z); q += [revolve('creel', [(.0004, -.014), (.026, -.014), (.028, -.011), (.024, -.008), (.024, .008), (.028, .011), (.026, .014), (.0004, .014)], L(.066, -.070, -.040), axes(RF[:, 2]), 'cable', EL, 'arms', 16)]
    a = np.linspace(0, 2 * pi, 20, endpoint=False)
    for i, y in enumerate((-.060, -.160)): p = F(a, 0 * a + y, .021); q.append(sweep(f'cclamp{i}', p, flat(.020, .006), 'rust', EL, 'arms', up=F(a, 0 * a + y, .06) - p, closed=True))
    # 계기판과 조종 손잡이: 팔을 굽히면 위로 오는 쪽
    O2, R2 = frame(F, .55, -.112, .019); n2 = R2[:, 2]; q += [*crate('board', O2, R2, (.056, .092, .015), 'rust', EL, 'arms', th=.004, bev=.004, dens=1.6)]; q += K.porthole('dialA', O2 + R2[:, 1] * .020 + n2 * .014, R2, .0170, EL, 'rustl', 'dial', nuts=0, n=16, deep=.004) + K.porthole('dialB', O2 - R2[:, 1] * .018 - R2[:, 0] * .010 + n2 * .014, R2, .0110, EL, 'rustl', 'dial', nuts=0, n=14, deep=.004)
    g = O2 - R2[:, 1] * .024 + R2[:, 0] * .016 + n2 * .012; q += [loft('lever', [g, g + n2 * .020 - R2[:, 1] * .004, g + n2 * .036 - R2[:, 1] * .012], .0036, 'gunm', EL, 'arms', 7, 4), revolve('knob', [(.0004, -.009), (.0065, -.007), (.0092, 0), (.0065, .007), (.0004, .009)], g + n2 * .040 - R2[:, 1] * .014, axes(n2), 'warhead', EL, 'arms', 10)]
    add(mod('arms', q)); SITES['줄 발사기 입구'] = ('elL', O - RF[:, 1] * .272, -RF[:, 1])

def boots(b, K, P, add, pair):
    """부두 장화: 쇠 앞코, 뒤꿈치와 바닥의 보조 분사구, 종아리 배관"""
    from bosskit import axes, frame
    B = b.B; SN = b.M['shin']; KN, AN = {'knL': 1}, {'anL': 1}; fl = b.H['floor']; o_ = pi / 2
    f = K.boots(b, 1.18, 1.10, .045, 'boot', k=.6, cap='rustl', base='sole', lugs=13); pair(mod('legs', f)); X = f[0].V; c = X.mean(0); w, e = np.linalg.eigh(np.cov((X - c)[:, [0, 2]].T)); d = np.array([e[0, 1], 0, e[1, 1]]) * np.sign(e[1, 1]); s = np.array([d[2], 0, -d[0]]); y0, y1 = ((X - c) @ d).min(), ((X - c) @ d).max()
    pair(turn(sheet('shaft', lambda u, v: SN(u * 2 * pi + pi, lerp(-.418, -.128, v), lerp(.016, .026, v) + .005 * sin(v * 19 + 1.6 * sin(u * 2 * pi)) * (1 - v) + .008 * ss(.86, .92, v) - .022 * ss(.965, 1, v)), LP(25), np.r_[np.linspace(0, .82, 11), .88, .93, .97, 1], 'boot', 'body', 'legs', .005, back=False, hem=(0, 0, 0, 0))[0], B['knL'].p + [.02, -.2, 0]))
    a = np.linspace(0, 2 * pi, 22, endpoint=False)
    for i, y in enumerate((-.185, -.335)): p = SN(a, 0 * a + y, .024 - .004 * i); pair(sweep(f'bootstrap{i}', p, flat(.024, .006), 'strap', KN, 'legs', up=SN(a, 0 * a + y, .06) - p, closed=True)); O, R = frame(SN, 1.35, y, .030 - .004 * i); pair(mod('legs', K.bricks(f'bootbuck{i}', [(O, R, (.026, .034, .007))], 'rustl', KN)))
    # 뒤꿈치 분사구
    h = np.array([c[0], fl + .098, c[2]]) + d * (y0 + .004); jd = unit(-d * .42 + [0, -1., 0]); RJ = axes(jd); O = h - d * .018
    pair(mod('legs', K.bricks('heelbox', [(h + d * .012 - [0, .004, 0], np.stack([-s, [0, 1., 0], -d], 1), (.054, .060, .026))], 'rust', AN, bev=.2), revolve('hbell', [(.016, -.030), (.022, -.026), (.022, -.010), (.0175, -.004), (.0185, .004), (.0245, .030), (.0255, .034), (.0235, .035), (.0225, .033)], O, RJ, 'scorch', AN, 'legs', 18, dens=1.2), inside(revolve('hburn', [(.0228, .033), (.0185, .016), (.0130, .006), (.0004, .004)], O, RJ, 'dark', AN, 'legs', 18))))
    SITES['장화 분사구 L'] = ('anL', O + jd * .034, jd); SITES['장화 분사구 R'] = ('anR', (O + jd * .034) * [-1, 1, 1], jd * [-1, 1, 1])
    sj = np.array([c[0], fl + .012, c[2]]) + d * lerp(y0, y1, .40); pair(mod('legs', revolve('soleburn', [(.0215, .000), (.0004, .001)], sj - [0, .004, 0], axes([0, -1, 0]), 'dark', AN, 'legs', 14), revolve('solerim', [(.0215, -.010), (.0290, -.008), (.0290, .003), (.0215, .004), (.0205, -.002)], sj, axes([0, -1, 0]), 'rust', AN, 'legs', 16))); SITES['장화 바닥 L'] = ('anL', sj, np.array([0, -1., 0]))
    # 종아리: 연료병과 배관
    O, R = frame(SN, 2.35, -.210, .042); pair(mod('legs', revolve('calfb', [(.0004, -.052), (.014, -.048), (.020, -.038), (.0205, 0), (.0205, .036), (.014, .046), (.007, .049), (.007, .060), (.0004, .061)], O, R[:, [2, 1, 0]] * [1, 1, -1], 'hull', KN, 'legs', 14)))
    for i, ox in enumerate((-.009, .009)):
        a0, e = O - R[:, 1] * .046 + R[:, 0] * ox, h - d * .012 + s * ox * 1.3 + [0, .020, 0]; g = lambda t, o: lerp(a0, e, t) - d * o; pairpipe(b, P, loft(f'cpipe{i}', [a0, g(.25, .004), g(.55, .008), g(.82, .008), e], .0055, 'pipe', K.mixw(b, KN, AN, lambda v: ss(.45, .80, v)), 'legs', 7, 14, up=s))
def pairpipe(b, P, q):
    import skin
    y = skin.flip(q, b); y.split = False; P.extend([q, y])

def under(b): return []

HAIR = (.020, .016, .014); IRIS = (.25, .55, .50); SKIN = dict(tone=(.42, .25, .175), scar=0., beard=1.); SKINSIZE = 512; EMIT = {'outfit': 2.4, 'skin': 4.5}
BR = .056      # 배지의 반 너비
TEAL = np.array([.012, .58, .39]); GLINT = .055      # GLINT: 순찰차 글씨의 반사 필름. 가로등이 없는 골목에서도 글씨가 가라앉지 않을 만큼만
MATS = ('badge', 'silver', 'ticket', 'epaul', 'thread', 'cover', 'coat', 'trouser', 'cap', 'glove', 'gaunt', 'boot', 'sole', 'strap', 'leather', 'iron', 'ironl', 'rust', 'rustl', 'hull', 'strapiron', 'scorch', 'burn', 'visor', 'lampg', 'brass', 'cable', 'steelw', 'gunm', 'warhead', 'dial', 'liner', 'welt', 'dark', 'pipe', 'ember', 'gunr', 'steel2r', 'bronze')

def fine(c, k=2.):
    """bosskit 재질은 큰 빌런용 무늬라 좌표를 늘려 영웅 크기로 줄인다"""
    c = dict(c)
    for n in ('P', 'd', 'su', 'sv', 'L', 'H', 'q0', 'q1', 'hw'):
        if n in c: c[n] = c[n] * k
    return c
def metal(c, k=2., **o): q = S['K'].metal(fine(c, k), **{**dict(border=False), **o}); q['h'] = q['h'] / k; return q

def oilskin(c, m, tint=(.0185, .0235, .0395), lining=(.058, .060, .072)):
    """방수 처리한 경찰 외투: 젖은 광, 접힌 줄과 단에서만 닳아 밝다. 안감은 잿빛 누비"""
    P, d, ao = c['P'], c['d'], c['ao']; T = np.asarray(tint, float); n1 = m.fbm(P, 6, 3, 2); n2 = m.fbm(P, 42, 4, 6); n3 = m.fbm(P, 240, 2, 9); inn = c['inn'] > .5
    w = m.fbm(P, 5, 2, 40); Q = P * [1, .62, 1] + .05 * w[..., None]; r1 = 1 - abs(m.fbm(Q, 17, 3, 12) * 2 - 1); r2 = 1 - abs(m.fbm(P * [1, 1.9, 1], 31, 3, 22) * 2 - 1); line = np.maximum(ss(.93, .995, r1), .6 * ss(.93, .995, r2)) * ss(.36, .62, n2 * .5 + n1 * .5)      # 가는 접힌 금
    run = m.fbm(P * [1, .07, 1], 75, 3, 31); wet = ss(.50, .68, run) * ss(.30, .60, n1); edge = ss(.0085, .001, d + (n2 - .5) * .010)
    col = T * (.80 + .40 * n1 + .14 * (n2 - .5) + .12 * (n3 - .5))[..., None]; col = m.mix(col, T * 2.0 + m.rgb(.020, .024, .032), clamp(line * .20 + edge * .55)); col = col * (1 - .22 * wet)[..., None]
    rough = .47 + .14 * (n2 - .5) - .15 * wet + .20 * line + .15 * edge; h = .0042 * m.fbm(Q, 17, 3, 12) + .0014 * r2 + .0004 * (n2 - .5) + .00012 * (n3 - .5)
    s = m.along(c); st = m.stitch(s, d, .0105, .0085, .0011); h += .0007 * st - .0012 * m.g(d, .0105, .0028) + .0012 * ss(.0125, .009, d); col = m.mix(col, T * 4.2 + .05, clamp(st * .75)); col = m.mix(col, T * .4, clamp(.55 * m.g(d, .0140, .0016)))
    q = abs(sin(c['su'] / .026 * pi)); L = np.asarray(lining, float); ql = L * (.45 + .55 * q ** .6)[..., None] * (.7 + .6 * n2)[..., None]; col = np.where(inn[..., None], ql, col); rough = np.where(inn, .92, rough); h = np.where(inn, .0016 * q ** .6, h)
    mud = ss(-.45, -.70, P[..., 1]) * ss(.42, .60, n1 * .5 + n2 * .5); col = m.mix(col, m.rgb(.090, .070, .046), clamp(mud * .28)); rough = rough + .2 * mud; col = col * (.42 + .58 * ss(.12, .85, ao))[..., None]
    return dict(col=np.maximum(col, 0), rough=clamp(rough, .2, 1), metal=0 * d, h=h)
def wreck(c, m, paint=None, cover=.5, base=.20, bare=.5, rust=1., tone=(1., 1., 1.)):
    """바다에서 건진 쇠: 녹 바탕, 벗겨지다 남은 군함 칠, 닳아 드러난 쇠 모서리. cover 칠이 남은 정도, bare 드러난 쇠, rust 녹의 정도"""
    P, ao = c['P'], c['ao']; d = np.where(c['L'] > 0, c['d'], .0062); n1 = m.fbm(P, 14, 4, 1); n2 = m.fbm(P, 52, 4, 8); n3 = m.fbm(P, 190, 2, 5); run = m.fbm(P * [1, .09, 1], 60, 3, 11)
    r = m.mix(m.mix(m.rgb(.050, .021, .012) + 0 * P, m.rgb(.170, .062, .021), ss(.34, .60, .5 * n2 + .5 * n1)), m.rgb(.330, .140, .045), ss(.56, .74, .65 * n2 + .35 * n3)) * m.rgb(*tone); metal = .15 + 0 * d; rough = .82 + .12 * (n2 - .5); h = .0016 * (n2 - .5) + .0004 * (n3 - .5) - .0009 * ss(.64, .74, m.fbm(P, 36, 3, 33))
    st = ss(1.02 - rust, 1.10 - rust, .55 * n1 + .45 * n2); steel_ = base * (.65 + .7 * n1)[..., None] * m.rgb(1, .955, .90); r = m.mix(steel_, r, st); metal = lerp(.95, metal, st); rough = lerp(.42 + .16 * (n2 - .5), rough, st)      # rust 가 낮으면 쇠가 남는다
    if paint is not None:
        q = cover - (.62 * n1 + .30 * n2 + .08 * n3) + .10 * (run - .5) - .16 * ss(.014, .0, d) - .20 * ss(.75, .35, ao); k = ss(-.008, .008, q); lip = m.g(q, -.004, .010); pc = np.asarray(paint, float) * (.70 + .45 * n1 + .25 * (run - .5))[..., None]; pc = m.mix(pc, m.rgb(.150, .062, .024), clamp(ss(.56, .70, run) * ss(.10, .0, q) * .75 + .25 * ss(.52, .7, n2)))
        r = m.mix(r, pc, k); r = m.mix(r, r * .35, clamp(lip * .55)); metal = metal * (1 - .9 * k); rough = lerp(rough, .50 + .16 * (n2 - .5), k); h = h + .0007 * k
    wear = ss(.0050, .0008, d + (n2 - .5) * .007) * bare * ss(.3, .6, ao); sc = m.scratch(P, 3) * .35 * bare; w = clamp(np.maximum(wear, sc)); r = m.mix(r, m.rgb(.50, .47, .43), w * .85); metal = np.maximum(metal, w); rough = lerp(rough, .34, w)
    dark = clamp((.66 - ao) * 1.7) * (.6 + .8 * n1); r = m.mix(r, m.rgb(.016, .013, .011), dark); return dict(col=np.maximum(r, 0), rough=clamp(rough + .15 * dark, .1, 1), metal=clamp(metal * (1 - .6 * dark)), h=h)
def rubberish(c, m, tint, rough=.40, rub=(.20, .165, .12)):
    P = c['P']; n = m.fbm(P, 16, 4, 3); n2 = m.fbm(P, 70, 3, 5); T = np.asarray(tint, float); sc = ss(.60, .78, m.fbm(P, 28, 4, 18)); col = T * (.65 + .7 * n)[..., None]; col = m.mix(col, m.rgb(*rub), clamp(sc * .45 + .35 * ss(.50, .72, n2) * ss(.4, .6, n))); dirt = clamp((.68 - c['ao']) * 1.6); col = m.mix(col, T * .25, dirt); return dict(col=col, rough=clamp(rough + .22 * (n - .5) + .30 * sc * .6 + .2 * dirt, .15, 1), metal=0 * n, h=.0010 * (n - .5) + .0003 * (n2 - .5))
def material(mt, c, m):
    mt = {'gunr': 'gunm', 'steel2r': 'steelw', 'bronze': 'rustl'}.get(mt, mt); K = S['K']; P, z = c['P'], np.zeros(c['d'].shape); no = {**c, 'd': z + .05}
    if mt == 'coat': return oilskin(c, m)
    if mt == 'cover': q = wreck(c, m, paint=(.012, .019, .048), cover=.90, base=.26, bare=1., rust=.40, tone=(.6, .55, .5)); q['rough'] = q['rough'] + .08 * (1 - q['metal']); return q
    if mt == 'trouser': return m.cloth({**c, 'd': z + .05}, (.030, .033, .044), .0060, .86, .0003, dust=1.2, hem=False)
    if mt == 'cap': return m.leather(no, (.022, .024, .032), .52, st=False)
    if mt == 'glove': return rubberish(c, m, (.030, .029, .030), .42, (.13, .125, .12))
    if mt == 'gaunt': return rubberish(c, m, (.030, .029, .030), .40, (.13, .125, .12))
    if mt == 'boot': return rubberish(c, m, (.026, .025, .023), .36, (.12, .10, .075))
    if mt == 'sole': return rubberish(c, m, (.030, .027, .024), .62, (.14, .11, .08))
    if mt == 'strap': q = m.strap(c); q['col'] = q['col'] * m.rgb(.52, .74, 1.02); q['rough'] = q['rough'] + .04; return q
    if mt == 'leather': return m.leather(c, (.040, .034, .030), .52)
    if mt == 'iron': q = wreck(c, m, base=.052, bare=.45, rust=.42, tone=(.6, .55, .5)); return q
    if mt == 'ironl': return wreck(c, m, base=.10, bare=.8, rust=.45, tone=(.7, .65, .6))
    # 압수 창고의 화기: 검게 물들인 쇠와 검은 칠. 녹은 틈에만 조금
    if mt == 'rust': return wreck(c, m, base=.060, bare=.85, rust=.40, tone=(.55, .5, .48))
    if mt == 'rustl': return wreck(c, m, base=.135, bare=1., rust=.38, tone=(.6, .55, .5))
    if mt == 'strapiron': return wreck(c, m, base=.075, bare=.8, rust=.38, tone=(.6, .55, .5))
    if mt == 'hull': q = wreck(c, m, paint=(.030, .034, .042), cover=.74, base=.20, bare=.75, rust=.42, tone=(.6, .52, .46)); q['rough'] = q['rough'] - .04; return q
    if mt == 'steelw': return wreck(c, m, base=.30, bare=1., rust=.36, tone=(.7, .65, .6))
    if mt == 'gunm': return wreck(c, m, base=.060, bare=.9, rust=.32, tone=(.7, .65, .6))
    if mt == 'warhead': return wreck(c, m, paint=(.46, .32, .055), cover=.76, base=.2, bare=.6, rust=.4, tone=(.6, .55, .5))
    if mt == 'scorch': q = wreck(c, m, base=.17, bare=.5, rust=.40, tone=(.6, .55, .52)); k = clamp(ss(.35, 1, c['v']) * (.35 + .7 * m.fbm(P, 40, 3, 4))); heat = m.g(c['v'], .42, .16) * .45; q['col'] = m.mix(q['col'], m.rgb(.20, .115, .050), heat); q['col'] = m.mix(q['col'], m.rgb(.016, .014, .013), k); q['rough'] = lerp(q['rough'], .75, k); return q
    if mt == 'badge': return dict(col=m.rgb(.6, .62, .66) + 0 * P, rough=z + .3, metal=z + 1, h=z)      # 그림은 finish 의 badgeart
    if mt == 'silver': q = wreck(c, m, base=.50, bare=.9, rust=.2, tone=(.6, .6, .6)); q['col'] = q['col'] * m.rgb(.97, 1., 1.06); q['rough'] = q['rough'] - .12; return q
    if mt == 'thread': return dict(col=m.rgb(.105, .112, .140) * (.6 + .8 * m.fbm(P, 200, 2, 3))[..., None], rough=z + .9, metal=z, h=z)
    if mt == 'epaul': q = m.cloth(c, (.019, .024, .042), .0032, .80, .0003, dust=0., hem=False); w = .5 + .5 * sin((c['su'] + c['sv']) / .0030 * 2 * pi); e = ss(.0062, .0050, c['d']) * (c.get('inn', z) < .5) * (c['d'] > -.001) * (c['H'] > .07); q['col'] = m.mix(q['col'], m.rgb(.46, .48, .52) * (.45 + .6 * w)[..., None], e); q['metal'] = .6 * e; q['rough'] = lerp(q['rough'], .42, e); q['h'] = q['h'] + .0010 * e * (.6 + .4 * w); return q
    if mt == 'ticket':                                                       # 노란 판지: 손때와 접힌 자국. 글씨는 finish 에서
        n = m.fbm(P, 60, 4, 6); n2 = m.fbm(P, 300, 2, 4); return dict(col=m.rgb(.66, .43, .060) * (.62 + .50 * n + .18 * (n2 - .5))[..., None] * (.55 + .45 * ss(.1, .7, c['ao']))[..., None], rough=z + .78, metal=z, h=.0003 * n2)
    if mt == 'burn': n = m.fbm(P, 60, 3, 2); k = clamp(c['v']); return dict(col=m.rgb(.022, .026, .024) + 0 * P, rough=z + .5, metal=z, h=z, emi=m.mix(TEAL, m.rgb(.45, 1., .86), .55 * k ** 4) * ((.02 + 1.05 * k ** 2.3 * (.8 + .4 * n)) * (.86 + .14 * cos(c['u'] * 2 * pi * 14)))[..., None])
    if mt == 'ember': n = m.fbm(P, 40, 3, 8); return dict(col=m.rgb(.016, .018, .016) + 0 * P, rough=z + .7, metal=z, h=z, emi=TEAL * (.62 * m.g(c['v'], .42, .26) * (.55 + .9 * n))[..., None])
    if mt == 'visor': n = m.fbm(P, 34, 3, 2); y = c['v'] - .40; x = abs(c['u'] - .5) * 2; soot = ss(.40, .75, m.fbm(P * [1, 2.5, 1], 48, 4, 7)); core = np.exp(-(y / .17) ** 2) * ss(1.0, .35, x); return dict(col=m.rgb(.006, .012, .012) + 0 * P, rough=.08 + .45 * soot, metal=z + .1, h=z, emi=TEAL * ((.030 + .38 * core * (.65 + .5 * n)) * (1 - .55 * soot))[..., None])
    if mt == 'lampg': return dict(col=TEAL * .3 + 0 * P, rough=z + .2, metal=z, h=z, emi=TEAL * (.55 + .5 * sin(pi * c['v']))[..., None])
    if mt == 'brass': q = metal(c, base=.30, tint=(1, .70, .34), edge=.62, rough=.38, verd=.35, rust=.12); return q
    if mt == 'cable': t = np.mod((c['su'] * .9 + c['sv'] * .55) / .0046, 1); s = sin(pi * t); q = metal(c, base=.24, tint=(1, .94, .86), edge=.5, rough=.46, rust=.45); q['h'] += .0009 * s; q['col'] = q['col'] * (.30 + .80 * s)[..., None]; return q
    if mt == 'pipe': return metal(c, base=.17, tint=(.92, .95, 1.02), edge=.55, rough=.40, rust=.16)
    if mt == 'dial': r = np.hypot(c['px'], c['py']); t = np.arctan2(c['px'], c['py']); tick = (abs(np.mod(t / (2 * pi) * 12 + .5, 1) - .5) < .09) * ss(.62, .66, r) * ss(.92, .88, r); a = np.array([.62, .78]); q = np.stack([c['px'], c['py']], -1); need = ss(.10, .05, abs(q @ [a[1], -a[0]])) * (q @ a > -.15) * (r < .74); col = m.rgb(.40, .35, .24) * (.55 + .6 * m.fbm(P, 90, 3, 2))[..., None]; return dict(col=m.mix(m.mix(col, m.rgb(.02, .02, .02), clamp(tick + ss(.14, .10, r))), m.rgb(.02, .02, .02), need), rough=z + .22, metal=z, h=z)
    if mt == 'welt': return K.material('welt', c, TEAL)
    if mt == 'dark': n = m.fbm(P, 60, 3); return dict(col=m.rgb(.014, .012, .011) * (.6 + .8 * n)[..., None], rough=z + .85, metal=z, h=z)
    if mt == 'liner': n = m.fbm(P, 60, 3); return dict(col=m.rgb(.022, .020, .018) * (.6 + .8 * n)[..., None], rough=z + .85, metal=z, h=z)
    raise ValueError(mt)

def finish(out, c, pid, parts, m):
    """부품 고유의 그림: 용접 줄, 못, 숨구멍, 번호, 깃의 박음줄, 솔기"""
    K = S['K']; b = finish.b; B = b.B; c = {k: np.nan_to_num(z) for k, z in c.items()}; name = np.array([p.name for p in parts]); P = c['P']; u, v, d, L, H, su, sv = (c[k] for k in ('u', 'v', 'd', 'L', 'H', 'su', 'sv')); x, y = (u - .5) * L, (v - .5) * H; n = m.fbm(P, 60, 4, 15); n9 = m.fbm(P, 230, 2, 3)
    def of(*q): return np.isin(pid, [i for i, z in enumerate(name) if any(z == w or (w[-1] == '*' and z.startswith(w[:-1])) for w in q)]).astype(float)
    def tint(k, rgb_, a=1.): out['col'] = m.mix(out['col'], m.rgb(*rgb_), clamp(k * a))
    def weld(k, t, s_, w=.0030):
        """용접 줄: 비늘처럼 겹친 살과 둘레의 달아올랐던 자국. t 줄까지의 거리, s_ 줄을 따라 잰 길이"""
        q = m.g(t, 0, w) * k; sc = .5 + .5 * cos((s_ / .0052 + 1.2 * (t / w) ** 2) * 2 * pi); out['h'] += q * (.0013 + .0007 * sc); tint(m.g(abs(t), w * 2.4, w) * k, (.030, .018, .013), .60); tint(q, (.150, .125, .105), .55 + .35 * 0); out['col'] = out['col'] * (1 - .45 * q * (1 - sc))[..., None]; out['rough'] = lerp(out['rough'], .48, q); out['metal'] = np.maximum(out['metal'], .75 * q)
    def hole(k, t, r): e = ss(r * 1.05, r * .8, t) * k; out['h'] -= .0026 * e; out['h'] += .0006 * m.g(t, r * 1.45, r * .3) * k; tint(e, (.005, .005, .005)); tint(m.g(t, r * 1.35, r * .35) * k, (.02, .014, .011), .5); out['metal'] *= 1 - e; out['rough'] = lerp(out['rough'], .9, e)
    def rivets(k, inset, step, r=.0034, col=(.25, .25, .26)):
        k = k * (np.minimum(L, H) > inset * 2.4); q = m.rivets(c, inset, step, 0); e = ss(r * 1.04, r * .84, q) * k; out['h'] += .0017 * e * np.sqrt(clamp(1 - (q / r) ** 2 * .8)); tint(e, col, .75 * ss(.25, .6, n)); tint(m.g(q, r * 1.3, r * .28) * k, (.014, .011, .009), .8); out['metal'] = np.maximum(out['metal'], .7 * e)
    def number(k, X, Y, text, w, h, gap, s_):
        """틀로 찍은 압수 번호. X 는 읽는 쪽으로 커진다"""
        e = ss(s_ * 1.12, s_ * .88, pen(X, Y, text, w, h, gap)) * k * ss(.66, .58, .5 * n + .5 * n9); tint(e, (.72, .72, .67), .92); out['metal'] *= 1 - .9 * e; out['rough'] = lerp(out['rough'], .6, e)
    def stencil(k, px, py, w, *q, col=(.60, .60, .56), chip=.5):
        e = ss(w * 1.12, w * .88, K.stroke(px, py, *q)) * k * ss(chip + .09, chip - .02, n) * ss(.80, .55, n9 * .6 + n * .4 + .1); tint(e, col, .85); out['metal'] *= 1 - .9 * e; out['rough'] = lerp(out['rough'], .62, e)
    ZERO = [(-.4, -1), (.4, -1), (.4, 1), (-.4, 1), (-.4, -1)]; SEVEN = [(-.45, 1), (.45, 1), (-.1, -1)]; put = lambda q, cx, cy, s_: [(cx + a * s_, cy + e * s_) for a, e in q]
    # ── 가면: 이마 이음 용접, 왼 볼에 덧댄 쇠, 오른 볼의 숨구멍, 둘레 못, 창 둘레 그을음
    k = of('mask'); X, Y = P[..., 0], P[..., 1]; weld(k, Y - .7010 - .0010 * sin(X * 40), X * 1.25); q = np.stack([X - .054, Y - .553], -1); t = .18; qx, qy = q[..., 0] * cos(t) + q[..., 1] * sin(t), q[..., 1] * cos(t) - q[..., 0] * sin(t); bx = np.maximum(abs(qx) - .021, abs(qy) - .027); i = ss(.0008, -.0008, bx) * k; out['h'] += .0014 * i; tint(i, (.115, .062, .036), .45 * ss(.35, .6, n)); weld(k * (P[..., 2] > .05), bx - .0008, np.where(abs(qx) - .021 > abs(qy) - .027, qy, qx), .0026)
    j = np.min([np.hypot(X + .042 + .0125 * a + .004 * (e % 2), Y - .578 + .0125 * e) for a in range(4) for e in range(4 - (a > 2))], 0); hole(k * (P[..., 2] > .05), j, .0030); rivets(k * (Y < .715), .0095, .026, .0036); so = ss(.045, .012, abs(Y - .642) - .010 * n) * ss(.10, .07, abs(X)) * k; tint(so, (.012, .011, .011), .62 * ss(.25, .65, n)); out['rough'] += .22 * so
    k = of('winframe'); m.bolts(out, c, k, sv, su * 0, [(z, 0) for z in np.linspace(0, float(H[k > 0].max()) if k.any() else 1, 15)[:-1]], .0034, (.24, .20, .16))
    # ── 추진기: 비늘창, 세로 용접, 꽃잎 홈
    O, up = S['axis']; k = of('hullB'); q = (P - O) @ up; an = np.mod(u, 1) * 2 * pi; k = k * (P[..., 1] > 0)
    for i in range(5): sl = np.maximum(abs(an - pi - .36 + .18 * i) * .075 - .0036, abs(q - .134) - .0150); e = ss(.0006, -.0006, sl) * k; out['h'] -= .0024 * e; tint(e, (.006, .006, .006)); out['metal'] *= 1 - e; tint(m.g(sl, .0014, .0010) * k, (.30, .26, .21), .5)
    weld(k * (q < .200), (an - 1.15) * .075, q)
    k = of('hullA'); weld(k, (an - 4.0) * .072, q); j = of('bell'); m.groove(out, c, j * ss(.30, .45, v), (np.mod(u * 14, 1) - .5) * L / 14, .0015, .0014); rivets(of('hoop2', 'strapiron') * 0, .01, .03)
    k = of('tank'); weld(k, sv - .042, su, .0026)
    # ── 상자들: 못, 용접, 하얀 부대 번호
    rivets(of('rack_*', 'breech_*', 'ammobox_*', 'board_*'), .0085, .026, .0031); rivets(of('hood_u', 'ammolid_u', 'saddle*'), .008, .030, .0032)
    k = of('rack_r', 'rack_l'); stencil(k, x + .052, y + .002, .0040, put(ZERO, -.014, 0, .0165), put(SEVEN, .012, 0, .0165))
    number(of('breech_r_R', 'breech_l_R') * (c['inn'] < .5), -y, -x, '0704-3', .0110, .0220, .0032, .0019)      # 약실 옆면. 뒤집힌 사본이라 거꾸로 그린다. 팔꿈치에서 손 쪽으로 읽는다
    # ── 경고 줄무늬: 추진기 아랫동, 발사대 챙, 약실 마개. 노란 칠은 모서리부터 닳는다
    def hazard(k, s_, p=.030):
        old = .5 * n + .5 * n9 + .13 * ss(.012, .0, d); t = abs(np.mod(s_ / p, 1) - .5) * 2; pa = k * ss(.61, .57, old) * (1 - .8 * m.scratch(P, 31)); ye = pa * ss(.46, .54, t); tint(pa, (.018, .018, .020), .9); tint(ye, (.60, .375, .030), .96); out['col'] = out['col'] * (1 - .35 * ye * ss(.42, .62, n))[..., None]; out['metal'] *= 1 - .95 * pa; out['rough'] = lerp(out['rough'], .52, pa); out['h'] += .0003 * pa
    O, up = S['axis']; Q = P * [1, 1, 1]; Q[..., 0] = abs(Q[..., 0]); q = (Q - O) @ up; hazard(of('hullA') * ss(.0215, .0225, q) * ss(.0475, .0465, q), an * .0735 + q); hazard(of('hood_f', 'hood_u'), su + sv, .034); hazard(of('breechcap_R') * (c['face'] > .5), P[..., 1] + P[..., 2], .022)
    # ── 배지, 뜯긴 견장 자리, 꼬리표 글씨
    badgeart(out, c, of('badge'), m, BR, cut=True)
    k = of('cape') * (c['inn'] < .5) * (P[..., 0] > 0); O_, R_ = S['at_'](S['ep'], .070, 0.); q = (P - O_) @ R_; bx = np.maximum(abs(q[..., 0]) - .0275, abs(q[..., 1]) - .068); k = k * (abs(q[..., 2]) < .04); tint(ss(.0015, -.0015, bx) * k, (.013, .017, .031), .85); st = m.stitch(np.where(abs(q[..., 0]) - .0275 > abs(q[..., 1]) - .068, q[..., 1], q[..., 0]), bx, -.0035, .0085, .0012) * k; tint(st * ss(.46, .54, n), (.30, .32, .38), .9); tint(st * ss(.54, .46, n), (.003, .004, .006), .9)
    for nm, sg, no in (('tagA', 1, '0704-1'), ('tagB', 1, '0704-2'), ('tagG_R', -1, '0704-3')):
        k = of(nm) * (c['inn'] < .5); h_ = float(H[k > 0].max()); X, Y = (.5 - u) * L * sg, (.5 - v) * h_; ik = lambda q, w, a=.92: tint(ss(w * 1.25, w * .75, q) * k * ss(.68, .58, n9), (.020, .016, .014), a); ik(pen(X, Y, '압수품', .0088, .0115, .0032, h_ * .20), .00085); ik(pen(X, Y, no, .0042, .0092, .0021, -h_ * .02), .00075); ik(abs(np.maximum(abs(X) - L * .44, abs(Y + h_ * .10) - h_ * .36)), .0006); br = np.mod(np.floor(X / .0011) * 7.31, 1) > .45; ik(np.where(br, 0, 9) + 9. * (abs(Y + h_ * .30) > h_ * .085) + 9. * (abs(X) > L * .36), .001); r_ = np.hypot(X, Y - h_ * .5 + .012); ik(r_ - .0024, .0008, 1.); tint(m.g(r_, .0045, .0012) * k, (.42, .13, .03), .8); tint(ss(.60, .72, n) * k, (.20, .10, .025), .55)
    m.streaks(out, c, of('rack_*', 'hullA', 'hullB', 'tank', 'ammobox_*', 'breech_*', 'mask', 'ctube'), .38, (.018, .017, .018), 60)
    # ── 덮개의 '경찰': 틀로 찍은 흰 글씨. 닳아 벗겨졌고 그 위를 붉은 칠로 그어 지웠다
    k = of('cover'); X = (.5 - u) * L; w_ = .0088; q = pen(X, y, '경찰', .184, .168, .020, .004); old = .5 * n + .5 * n9 + .10 * ss(.012, .0, d); e = ss(w_ * 1.06, w_ * .90, q) * k * ss(.63, .59, old) * (1 - .85 * m.scratch(P * [1, 1, .2], 21)); line = np.maximum(ss(.0032, .0024, abs(y + .0925)), 0) * k * ss(.56, .50, old) * (abs(X) < .235) * (abs(X - .150) > .058)
    e = np.maximum(e, line); out['h'] += .00035 * e; tint(m.g(q, w_ * 1.05, .0016) * k, (.006, .007, .010), .35); tint(e, (.80, .80, .76), .96); out['col'] = out['col'] * (1 - .22 * e * ss(.45, .65, n))[..., None]; out['metal'] *= 1 - e; out['rough'] = lerp(out['rough'], .58, e)
    number(k, X - .150, y + .0905, '0704-1', .0125, .0170, .0040, .0015)
    r = np.maximum(brushed(X, y, (-.244, -.040), (.236, .022), .0112, 3, .55), brushed(-X, y, (-.232, -.030), (.222, .004), .0085, 8, .95)) * k; tint(r, (.50, .016, .012), .97); out['col'] = out['col'] * (1 - .30 * r * ss(.40, .62, n9))[..., None]; out['h'] += .0005 * r; out['metal'] *= 1 - r; out['rough'] = lerp(out['rough'], .56, r); out['emi'] += m.rgb(.80, .82, .80) * (GLINT * e * (1 - r))[..., None] + m.rgb(.9, .03, .02) * (GLINT * r)[..., None]
    # ── 외투: 깃의 줄 박음, 자락 솔기와 주머니, 어깨 덧댐, 몸통 솔기
    TH = (.115, .130, .175); seam = lambda k, t, s_, off=.0048: m.seam(out, c, k, t, s_, off, TH, .0085, .0012, .0015); w = (c['inn'] < .5)
    k = of('collar', 'collar_in') * (d > .014)
    for i in range(6): q = sv - .030 - .026 * i; st = m.stitch(su, q, 0, .0080, .0010) * k; out['h'] += .0005 * st - .0007 * m.g(q, 0, .0030) * k; tint(st, TH, .65); tint(m.g(q, 0, .0030) * k, (.006, .008, .014), .35)
    k = of('skirt') * w; seam(k * (d > .012), x + .055 - .02 * v, sv); seam(k * (d > .012), x - .105 + .015 * v, sv); q = np.maximum(abs(x - .030) - .040, abs(sv - .145) - .010); t = m.g(q, 0, .0013) * k; out['h'] += .0010 * ss(.001, -.001, q) * k - .0010 * t; tint(t, (.005, .007, .012), .8); st = m.stitch(x + sv, q, -.0045, .0085, .0011) * k; tint(st, TH, .7)
    k = of('cape') * w * (d > .012); seam(k, abs(x) - .175, sv); m.patch(out, c, of('cape') * w, x + .215, y - .010, .070, .058, (.036, .043, .066), (.16, .18, .24)); k = of('coat'); seam(k, abs(abs(x) - .22), sv)
    k = of('peplum') * w; q = np.maximum(abs(x - .02) - .045, abs(sv - .110) - .030); t = m.g(q, 0, .0013) * k; out['h'] += .0012 * ss(.001, -.001, q) * k - .0010 * t; tint(t, (.005, .007, .012), .8); st = m.stitch(x + sv, q, -.0045, .0085, .0011) * k; tint(st, TH, .7)
    # 소매와 바지: 바깥 솔기, 접힌 그늘
    X = P * [1, 1, 1]; X[..., 0] = abs(X[..., 0])
    for part, J in (('sleeve', 'shL'), ('trouser', 'hipL'), ('trouser', 'knL')):
        q = (X - B[J].p) @ B[J].R; k = of(part) * (q[..., 1] < .0) * (q[..., 1] > -.42) * (q[..., 0] > 0); seam(k * (abs(q[..., 2]) < .03), q[..., 2] + .012, q[..., 1])
        if part == 'trouser': tint(k * ss(.0125, .0110, abs(q[..., 2] - .008)) * ss(.66, .52, n), (.150, .170, .225), .75)      # 제복 바지의 옆줄
    m.gloved(out, c, of('glove'), B, (.075, .075, .080), (.022, .021, .022)); k = of('gaunt'); q = H - sv - .034; t = ss(.0055, .0045, abs(q)) * k * ss(.70, .5, n); tint(t, (.30, .31, .33), .7); m.groove(out, c, k, q - .012, .0014, .0010); m.groove(out, c, k, q + .012, .0014, .0010)
    k = of('shaft'); q = H - sv - .042; t = ss(.0060, .0050, abs(q)) * k * ss(.70, .5, n); tint(t, (.30, .31, .33), .55); k = of('vamp'); m.groove(out, c, k, (v - .60) * .3, .0016, .0012); k = of('cap'); seam(k, (np.mod(u * 4, 1) - .5) * L / 4 * ss(.0, .5, v), sv, .004); k = of('kneepad'); seam(k, abs(y) - .022, su)
    for nm, a, e in (('lock', .033, .026), ('buckle', .040, .035)):
        k = of(nm) * (c['inn'] < .5) * (np.minimum(L, H) > .04); q = np.maximum(abs(x) - a * .52, abs(y) - e * .46); t = ss(.0008, -.0008, q) * k; out['h'] -= .0030 * t; tint(t, (.030, .031, .034)); out['metal'] *= 1 - t; out['rough'] = lerp(out['rough'], .7, t); tint(m.g(q, .0012, .0012) * k, (.46, .47, .49), .6)
        t = ss(.0052, .0044, abs(y)) * (x > -a * .60) * (x < a * .80) * k; out['h'] += .0040 * t; tint(t, (.36, .37, .39), .9); out['metal'] = np.maximum(out['metal'], .8 * t); m.bolts(out, c, k, x, y, [(i_ * a * .78, j_ * e * .76) for i_ in (-1, 1) for j_ in (-1, 1)], .0034, (.24, .20, .16))
