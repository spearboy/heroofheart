"""인체에서 바로 떼는 부품: 얼굴, 눈, 속눈썹, 속옷(활동복), 장갑, 머리카락"""
import numpy as np
import mh
from kit import *

def cut(b, keep, off, mat, mod, name, half=True, dens=1., relax=0, faces=None):
    """몸의 면을 골라 off 만큼 띄운다. UV 는 MakeHuman 배치를 미터 단위로 바꿔 쓴다. faces 를 주면 몸 대신 그 면들(이, 혀 같은 보조 메시)에서 고른다"""
    H = b.H; V = H['V']; T = b.T if faces is None else tri([H['F'][i] for i in faces]); ids = [i for i in (b.faces if faces is None else faces) if keep(H['F'][i])]; N = normals(V, T); X = V.copy()
    if relax:                                                                     # 살의 굴곡을 천처럼 고르게
        E = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0)
        for _ in range(relax):
            S = np.zeros_like(X); c = np.zeros(len(X)); np.add.at(S, E[:, 0], X[E[:, 1]]); np.add.at(S, E[:, 1], X[E[:, 0]]); np.add.at(c, E[:, 0], 1); np.add.at(c, E[:, 1], 1); m = c > 0; X[m] = lerp(X[m], S[m] / c[m, None], .5)
        X = np.where((np.sum((X - V) * N, -1) < 0)[:, None], V, X); N = normals(X, T)
    X = X + N * off
    if half: ids = [i for i in ids if V[H['F'][i]][:, 0].mean() > 0]
    key = {}; P = []; uv = []; F = []; src = []
    for i in ids:
        q = []
        for v, t in zip(H['F'][i], H['FT'][i]):
            if (v, t) not in key: key[(v, t)] = len(P); P.append(X[v]); uv.append(H['vt'][t]); src.append(v)
            q.append(key[(v, t)])
        F.append(q)
    P, uv, F, src = np.array(P), np.array(uv), tri(F), np.array(src)
    A = lambda Q: np.linalg.norm(np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]]), axis=1).sum() if Q.shape[1] == 3 else abs((Q[F[:, 1], 0] - Q[F[:, 0], 0]) * (Q[F[:, 2], 1] - Q[F[:, 0], 1]) - (Q[F[:, 2], 0] - Q[F[:, 0], 0]) * (Q[F[:, 1], 1] - Q[F[:, 0], 1])).sum()
    uv = uv * np.sqrt(A(P) / A(uv)); p = Part(name, P, F, uv, mat, b.W[src], mod, dens, None, dict(d=np.full(len(P), .05)), N[src]); p.src = src; p.split = True; return p

def head(b): return cut(b, lambda f: b.V[f][:, 1].mean() > .455 and abs(b.V[f][:, 0]).mean() < .13, 0, 'skin', 'head', 'head', half=False)
def suit(b, foot=-.60):
    w = b.H['W']; c = [i for i, n in enumerate(b.H['names']) if n[:2] == 'wr' or n[0] == 'f' and n[1].isdigit()]; hand = w[:, c].sum(1)
    q = cut(b, lambda f: hand[f].mean() < .62 and b.V[f][:, 1].mean() > foot and b.V[f][:, 1].mean() < .50, .0035, 'suit', 'arms', 'suit', relax=4, dens=.8); s = q.V[q.F].mean(1)
    # 팔은 1인칭에서도 보이므로 따로 나눈다
    a = np.isin(b.main[q.src], [b.ix[n] for n in ('shL', 'elL', 'wrL')]); m = a[q.F].mean(1) > .5; out = []
    for nm, mod, k in (('suit_arm', 'arms', m), ('suit_body', 'legs', ~m)):
        u, inv = np.unique(q.F[k], return_inverse=True); p = Part(nm, q.V[u], inv.reshape(-1, 3), q.uv[u], 'suit', q.W[u], mod, .8, None, {x: y[u] for x, y in q.A.items()}, q.N[u]); p.split = True; out += [p, flip(p, b)]
    return out
def glove(b):
    w = b.H['W']; c = [i for i, n in enumerate(b.H['names']) if n[:2] == 'wr' or n[0] == 'f' and n[1].isdigit()]; hand = w[:, c].sum(1)
    q = cut(b, lambda f: hand[f].mean() > .45 and b.V[f][:, 0].mean() > .3, .0016, 'glove', 'arms', 'glove', dens=1.25); return [q, flip(q, b)]
def flip(p, b):
    """가중치 배열까지 좌우를 바꾼 사본"""
    q = flip_x(p); sw = [b.ix.get(n[:-1] + {'L': 'R', 'R': 'L'}[n[-1]], i) if n[-1] in 'LR' else i for i, n in enumerate(b.names)]; q.W = p.W[:, sw]; q.split = True; return q

def mouth(b):
    """이와 혀: 인체에 딸린 보조 메시를 그대로 쓴다. 표정 목표가 이 정점들도 움직여서 입을 벌리면 아랫니와 혀가 턱을 따라 내려간다.
    arc 는 앞니 가운데에서 잰 둘레 길이, crown 은 씹는 끝에서 잰 높이(m). 입이 보이는 캐릭터만 쓴다(캐릭터 파일의 MOUTH = True)"""
    out = []; FG = b.H['FG']
    for grp, nm, up, dv in (('helper-upper-teeth', 'teethU', 1, (0, -.0022, .0008)), ('helper-lower-teeth', 'teethL', -1, (0, .0006, -.0004))):
        fs = [i for i, q in enumerate(FG) if q == grp]; vs = np.unique(np.concatenate([b.H['F'][i] for i in fs])); P = b.V[vs]; arc = np.arctan2(P[:, 0], P[:, 2] - (P[:, 2].max() - .03)) * .03
        edge = np.array([(up * P[abs(arc - a) < .007, 1]).min() for a in arc]) * up; crown = dict(zip(vs, up * (P[:, 1] - edge))); A = dict(zip(vs, arc))      # 그 자리의 씹는 끝에서 잰 높이
        p = cut(b, lambda f: np.mean([crown[v] for v in f]) < .0105, 0, 'teeth', 'head', nm, half=False, dens=.6, faces=fs)      # 뿌리 쪽 덩어리는 뺀다(입술을 당기면 턱살을 뚫고 나온다)
        p.A['arc'] = np.array([A[v] for v in p.src]); p.A['crown'] = np.array([crown[v] for v in p.src]); p.V = p.V + dv; out.append(p)     # 윗니는 조금 내려 입을 벌리면 입술 아래로 보이게
    return out + [cut(b, lambda f: True, 0, 'tongue', 'head', 'tongue', half=False, dens=.4, faces=[i for i, q in enumerate(FG) if q == 'helper-tongue'])]
def oral(b):
    """입 안의 살(입술 뒤 주머니)과 콧구멍 속: 앞으로 쏜 광선이 제 얼굴에 막히는 정점. 겉살 바로 뒤(5mm 안쪽)는 0 으로 두어 살빛을 남긴다.
    표정을 겹치면 그 얕은 안벽이 턱과 입가의 겉살을 뚫고 나올 수 있는데, 살빛이면 눈에 띄지 않는다"""
    V = b.V; N = normals(V, b.T); i, d = mh.target('mouth/mouth-upperlip-volume-incr'); c = V[i[np.linalg.norm(d, axis=1) > 0]].mean(0); out = np.zeros(len(V))
    for v in np.nonzero((abs(V[:, 0]) < .04) & (abs(V[:, 1] - c[1]) < .04) & (V[:, 2] < c[2] + .012) & (V[:, 2] > c[2] - .12))[0]:
        h = b.tree.ray_cast(Vector(V[v] + N[v] * 6e-4), Vector((0, 0, 1)), .12) if v < 13380 else (None,)
        if h[0] is not None: out[v] = ss(.005, .012, h[3])
    return out

def eyes(b, r=.0146):
    out = []
    for S, g in (('L', 'helper-l-eye'), ('R', 'helper-r-eye')):
        ids = np.unique(np.concatenate([b.H['F'][i] for i, q in enumerate(b.H['FG']) if q == g])); c = b.V[ids].mean(0); s = 1 if S == 'L' else -1
        prof = []
        for a in np.r_[0, .16, .30, .42, .50, .58, .72, .95, 1.25, 1.6]:                                 # 각막이 볼록한 눈알
            k = r + .0011 * ss(.52, .0, a); prof.append((max(k * np.sin(a), 1e-5), k * np.cos(a)))
        yaw = s * .05; Z = np.array([np.sin(yaw), -.02, np.cos(yaw)]); Z = unit(Z); X = unit(np.cross([0, 1, 0], Z)); R = np.stack([np.cross(Z, X) * 0 + X, Z, np.cross(X, Z)], 1)
        p = revolve('eye' + S, prof[::-1], c + [0, 0, -.0004], R, 'eye', {'head': 1}, 'head', 24); a = p.A['u'] * 2 * pi; rr = np.linalg.norm((p.V - c) - np.outer((p.V - c) @ Z, Z), axis=1); ang = np.arctan2(rr, (p.V - c) @ Z)
        p.uv = np.stack([ang * np.sin(a), ang * np.cos(a)], -1) * .0146; p.A['ang'] = ang; p.A['tha'] = a; p.mirror = 'eyeL' if S == 'R' else None; p.dens = 1.0; out.append(p)
    return out

def lean(b, over, k=.8, sleeve=None):
    """suit + glove 에서 겉옷(over: 몸과 같은 가중치를 쓰는 옷)에 덮여 안 보이는 면을 빼고 장갑 삼각형을 k 배로 줄인다. 번 삼각형은 겉에 쓴다. sleeve 는 팔을 덮은 옷"""
    from bosskit import thin
    arm, _, body, _ = suit(b); body = tuck(body, over); arm = tuck(arm, sleeve) if sleeve else arm; gl = thin(glove(b)[0], k); return [arm, flip(arm, b), body, flip(body, b), gl, flip(gl, b)]
