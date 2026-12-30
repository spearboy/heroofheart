"""맞춘 인체에서 재단에 쓸 곡면 지도와 가중치를 만든다. 한 번 재면 저장해 두고 다시 쓴다"""
import copy, hashlib, os, pickle
import numpy as np
import mh, kit
from kit import *

def TC(y): return 0 * y, np.interp(y, [-.15, 0, .15, .35, .5], [.0, .015, .02, .01, .0])
def HC(y): return 0 * y, 0 * y + .035

class Body:
    def __init__(s, spec, w=1.0):
        H = mh.human(spec, w); s.H = H; s.B = {b.name: b for b in H['bones']}; s.names = list(H['names']); s.ix = H['ix']
        s.faces = [i for i, g in enumerate(H['FG']) if g == 'body']; s.V = H['V']; s.T = tri([H['F'][i] for i in s.faces]); s.W = s.helpers(H['W'].copy())
        s.tree = bvh(s.V, s.T); s.main = H['W'].argmax(1)
        key = hashlib.md5(pickle.dumps((sorted(spec.items()), w, 7, *(((mh.UA, mh.FA, mh.TH, mh.SH),) if (mh.UA, mh.FA, mh.TH, mh.SH) != (.29, .26, .43, .42) else ())))).hexdigest()[:12]; f = os.path.join(os.path.dirname(__file__), '.cache', key + '.pkl')
        if os.path.exists(f): s.M = pickle.load(open(f, 'rb'))
        else:
            s.M = s.maps(); os.makedirs(os.path.dirname(f), exist_ok=True); pickle.dump(s.M, open(f, 'wb'))
    def sub(s, *pre, thr=.5):
        """그 뼈들이 움직이는 면만"""
        c = [i for i, n in enumerate(s.H['names']) if any(n.startswith(p) for p in pre)]; w = s.H['W'][:, c].sum(1); return bvh(s.V, s.T[(w[s.T].mean(1) > thr)])
    def helpers(s, W):
        """접힘과 비틀림을 나누는 보조 뼈: elH knH 는 반만 굽고, shU hipU 는 비틀리지 않는다"""
        add = [a + S for S in 'LR' for a in ('shU', 'elH', 'hipU', 'knH')]
        for n in add: s.ix[n] = len(s.names); s.names.append(n)
        W = np.concatenate([W, np.zeros((len(W), len(add)))], 1); g = lambda n: W[:, s.ix[n]]
        for S in 'LR':
            for a, b, h in (('sh', 'el', 'elH'), ('hip', 'kn', 'knH')):
                m = np.minimum(g(a + S), g(b + S)); W[:, s.ix[h + S]] = 2 * m; W[:, s.ix[a + S]] -= m; W[:, s.ix[b + S]] -= m
            for a, h, L in (('sh', 'shU', mh.UA), ('hip', 'hipU', mh.TH)):
                b = s.B[a + S]; t = -((s.V - b.p) @ b.R)[:, 1] / L; k = 1 - ss(.12, .8, t); x = g(a + S).copy(); W[:, s.ix[h + S]] = x * k; W[:, s.ix[a + S]] = x * (1 - k)
        assert abs(W[:13380].sum(1) - 1).max() < 1e-5; return W
    def maps(s):
        I = np.eye(3); O = np.zeros(3); M = {}
        z = TC
        tor = s.sub('pelvis', 'spine', 'chest', 'neck', 'cl', 'hip', thr=.55)
        M['torso'] = Tube(tor, I, O, -.13, .47, .34, 130, 180, z, (4, 3)); M['torso2'] = Tube(tor, I, O, -.13, .47, .34, 100, 144, z, (9, 7))
        for S in 'L':
            b = s.B['sh' + S]; M['uarm'] = Tube(s.sub('sh' + S, 'el' + S, 'cl' + S, 'chest'), b.R, b.p, -mh.UA, .02, .13, 60, 90, smooth=(2, 2))
            b = s.B['el' + S]; M['farm'] = Tube(s.sub('sh' + S, 'el' + S, 'wr' + S), b.R, b.p, -mh.FA - .02, .05, .12, 70, 90, smooth=(3, 2))
            b = s.B['hip' + S]; M['thigh'] = Tube(s.sub('hip' + S, 'kn' + S, 'pelvis'), b.R, b.p, -mh.TH, .0, .2, 70, 90, smooth=(3, 2))
            b = s.B['kn' + S]; M['shin'] = Tube(s.sub('hip' + S, 'kn' + S, 'an' + S), b.R, b.p, -mh.SH, .09, .16, 90, 90, smooth=(3, 2))
            b = s.B['sh' + S]; M['shoulder'] = Dome(s.sub('sh' + S, 'cl' + S, 'chest', 'el' + S), b.p + [-.015, -.03, 0], (.62, .78, 0), (0, 0, 1), .32, 2.0, smooth=(5, 4))
        b = s.B['wrL']; M['hand'] = Tube(s.sub('wrL', 'elL', thr=.55), b.R, b.p, -.10, .01, .08, 50, 90, smooth=(3, 2))
        hd = s.sub('head', 'neck', thr=.4); M['head'] = Tube(hd, I, O, .485, .74, .3, 110, 144, HC, (2, 1.5)); M['head2'] = Tube(hd, I, O, .485, .74, .3, 110, 144, HC, (4.5, 3)); q = M['mask'] = copy.copy(M['head2']); q.r = kit.blur(np.maximum(q.r, M['head'].r + .0030), 1.6, 1.4)
        M['skull'] = Dome(hd, (0, .655, .035), (0, 1, 0), (0, 0, 1), .3, 2.2, smooth=(3, 2))
        M['mantle'] = Dome(s.sub('chest', 'cl', 'neck', 'sh', 'spine', thr=.5), (0, .30, .0), (0, 1, 0), (0, 0, 1), .5, 2.1, 90, 144, smooth=(5, 5))
        return M
    def weights(s, P, k=1):
        """가까운 살의 가중치. k>1 이면 둘레를 평균해 부드럽게"""
        out = np.zeros((len(P), len(s.names))); D = [np.zeros(3)] + [unit(np.array(d, float)) * .018 for d in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))][:k - 1]
        for i, p in enumerate(P):
            for d in D:
                q, n, f, _ = s.tree.find_nearest(Vector(p + d)); a, b, c = s.T[f]; A, B, C = s.V[a], s.V[b], s.V[c]; q = np.array(q); v0, v1, v2 = B - A, C - A, q - A
                d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; m = d00 * d11 - d01 * d01; y = (d11 * d20 - d01 * d21) / m if m > 1e-18 else 0; z = (d00 * d21 - d01 * d20) / m if m > 1e-18 else 0
                out[i] += s.W[a] * (1 - y - z) + s.W[b] * y + s.W[c] * z
        out = np.maximum(out, 0); return out / out.sum(1, keepdims=True)
