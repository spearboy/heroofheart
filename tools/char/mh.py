"""MakeHuman(CC0) 기본 인체 → 체형과 얼굴 변형 → 게임 뼈대에 맞춤.
좌표는 게임과 같다: 미터, y 위, z 앞, x+ 가 왼쪽. 원점은 골반."""
import gzip, json, os
import numpy as np
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'makehuman')
# 게임 관절 길이(src/core.js, src/rig.js 와 같아야 한다)
UA, FA, TH, SH, FOOT = 0.29, 0.26, 0.43, 0.42, 0.08
LEG = TH + SH + FOOT          # 몸 전체 크기의 기준. 빌런이 다리 길이(TH, SH)를 바꿔도 몸통 크기는 그대로다

def load():
    v, vt, f, ft, fg, g = [], [], [], [], [], ''
    for l in open(os.path.join(D, '3dobjs/base.obj'), encoding='utf8'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': g = p[1]
        elif p[0] == 'f':
            q = [x.split('/') for x in p[1:]]
            f.append([int(x[0]) - 1 for x in q]); ft.append([int(x[1]) - 1 for x in q]); fg.append(g)
    return np.array(v) * 0.1, np.array(vt), f, ft, np.array(fg)

def target(path):
    i, d = [], []
    for l in gzip.open(os.path.join(D, 'targets', path + '.target.gz'), 'rt', encoding='utf8'):
        p = l.split()
        if len(p) == 4 and p[0][0] != '#': i.append(int(p[0])); d.append([float(x) for x in p[1:]])
    return np.array(i, int), np.array(d).reshape(-1, 3) * 0.1

def morph(V, spec):
    for k, w in spec.items():
        if abs(w) < 1e-6: continue
        i, d = target(k)
        if len(i): V[i] += d * w

def macro(sex=1.0, age='young', muscle=0.7, weight=0.5, race=(0.5, 0.5, 0.0), ideal=0.8):
    """sex 1 남 0 여, race (백, 동, 흑) 비율"""
    out = {}
    M = {'maxmuscle': max(0, muscle * 2 - 1), 'averagemuscle': 1 - abs(muscle * 2 - 1), 'minmuscle': max(0, 1 - muscle * 2)}
    W = {'maxweight': max(0, weight * 2 - 1), 'averageweight': 1 - abs(weight * 2 - 1), 'minweight': max(0, 1 - weight * 2)}
    for s, ws in (('male', sex), ('female', 1 - sex)):
        for r, wr in zip(('caucasian', 'asian', 'african'), race): out[f'macrodetails/{r}-{s}-{age}'] = ws * wr
        for m, wm in M.items():
            for w, ww in W.items():
                out[f'macrodetails/universal-{s}-{age}-{m}-{w}'] = ws * wm * ww
            if m != 'minmuscle' and age == 'young': out[f'macrodetails/proportions/{s}-young-{m}-averageweight-idealproportions'] = ws * wm * ideal
    return out

def lr(name, w): return {name.replace('*', s): w for s in 'lr'}

# MakeHuman 뼈 → 게임 뼈
MAP = {'Root': 'pelvis', 'pelvis': 'pelvis', 'spine_01': 'spine', 'spine_02': 'spine+chest', 'spine_03': 'chest', 'neck_01': 'neck', 'head': 'head',
       'clavicle_l': 'clL', 'upperarm_l': 'shL', 'lowerarm_l': 'elL', 'hand_l': 'wrL', 'thigh_l': 'hipL', 'calf_l': 'knL', 'foot_l': 'anL', 'ball_l': 'toL'}
for i, n in enumerate(('index', 'middle', 'ring', 'pinky', 'thumb')):
    for k in range(3): MAP[f'{n}_0{k+1}_l'] = f'f{i}{"abc"[k]}L'
MAP.update({k[:-1] + 'r': v[:-1] + 'R' for k, v in list(MAP.items()) if k.endswith('_l')})

def joints(V, fg_faces):
    """관절 표시 상자의 중심"""
    J = {}
    for g, ids in fg_faces.items():
        if g.startswith('joint-'): J[g[6:]] = V[ids].mean(0)
    return J

def rot_between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)

class Bone:
    def __init__(s, name, parent, off, R=None):
        s.name, s.parent, s.off = name, parent, np.array(off, float)
        s.R = np.eye(3) if R is None else R          # 묶을 때(바인드) 월드 회전
        s.p = s.off.copy() if parent is None else parent.p + parent.R @ s.off

def human(spec, w=1.0):
    """spec: 변형 이름→세기. w: 어깨와 골반 폭(게임 캐릭터의 w). 돌려주는 값은 게임 뼈대에 맞춘 몸"""
    V, vt, F, FT, FG = load(); morph(V, spec)
    gi = {}
    for f, g in zip(F, FG):
        if g.startswith('joint-'): gi.setdefault(g, set()).update(f)
    gi = {k: sorted(v) for k, v in gi.items()}
    J = joints(V, gi)
    names = json.load(open(os.path.join(D, 'rigs/standard/weights.game_engine.json')))['weights']
    rig = json.load(open(os.path.join(D, 'rigs/standard/rig.game_engine.json'))); rig = rig.get('bones', rig)
    def jp(b, end='head'):
        h = rig[b][end]
        if h['strategy'] == 'CUBE': return J[h['cube_name'][6:]].copy()
        if h['strategy'] == 'VERTEX': return V[h['vertex_index']].copy()
        if h['strategy'] == 'MEAN': return V[h['vertex_indices']].mean(0)
        raise ValueError(h)
    M = {b: (jp(b), jp(b, 'tail')) for b in rig}
    # 전체 크기: 엉덩이 관절 높이를 맞춘다
    gy = V[:13380, 1].min(); s = LEG / (M['thigh_l'][0][1] - gy)
    hipm = (M['thigh_l'][0] + M['thigh_r'][0]) / 2; O = np.array([0, -.05, -.015])
    # ── 게임 뼈대를 인체 자세 그대로 세운다 (길이는 게임, 방향은 인체)
    B = {}
    def add(n, p, off, R=None): B[n] = Bone(n, B.get(p), off, R); return B[n]
    add('pelvis', None, (0, 0, 0)); add('spine', 'pelvis', (0, .08, 0)); add('chest', 'spine', (0, .16, 0))
    add('neck', 'chest', (0, .265, 0)); add('head', 'neck', (0, .085, .008))
    down = np.array([0, -1., 0])
    for S, sd, m in (('L', 1, 'l'), ('R', -1, 'r')):
        a, b, c = M['upperarm_' + m][0], M['lowerarm_' + m][0], M['hand_' + m][0]
        t = M['middle_01_' + m][0]
        # 경첩 축을 맞추려고 팔꿈치, 손목은 앞뒤 굽힘만 남긴다
        Ru = rot_between(down, b - a); Rf = rot_between(Ru @ down, c - b) @ Ru; Rh = rot_between(Rf @ down, t - c) @ Rf
        add('cl' + S, 'chest', (sd * .06, .19, 0)); add('sh' + S, 'cl' + S, ((a - hipm) * s + O - B['cl' + S].p) * [1, 1, .4], Ru)   # 어깨는 실제 인체 관절 위치
        add('el' + S, 'sh' + S, (0, -UA, 0), Rf); add('wr' + S, 'el' + S, (0, -FA, 0), Rh)
        a, b, c = M['thigh_' + m][0], M['calf_' + m][0], M['foot_' + m][0]
        Rt = rot_between(down, b - a); Rs = rot_between(Rt @ down, c - b) @ Rt
        add('hip' + S, 'pelvis', (sd * .088 * w, -.05, 0), Rt); add('kn' + S, 'hip' + S, (0, -TH, 0), Rs)
        add('an' + S, 'kn' + S, (0, -SH, 0)); add('to' + S, 'an' + S, (0, -.045, .115))
    # ── 가중치를 게임 뼈로 옮긴다
    bn = list(B) + [f'f{i}{k}{S}' for S in 'LR' for i in range(5) for k in 'abc']; ix = {n: i for i, n in enumerate(bn)}
    W = np.zeros((len(V), len(bn)))
    for b, L in names.items():
        if b not in MAP: continue
        t = MAP[b].split('+')
        for i, x in L: 
            for q in t: W[int(i), ix[q]] += x / len(t)
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    # ── 뼈마다 인체 관절 → 게임 관절로 옮기는 변환(이동 + 길이 방향 늘이기)을 가중치로 섞는다
    rev = {}
    for k, v in MAP.items(): rev.setdefault(v.split('+')[0], k)
    seg = {'pelvis': ('pelvis', 'spine_01'), 'spine': ('spine_01', 'spine_03'), 'chest': ('spine_03', 'neck_01'), 'neck': ('neck_01', 'head')}
    nxt = {'pelvis': 'spine', 'spine': 'chest', 'chest': 'neck', 'neck': 'head'}
    for S in 'LR': nxt.update({f'cl{S}': f'sh{S}', f'sh{S}': f'el{S}', f'el{S}': f'wr{S}', f'hip{S}': f'kn{S}', f'kn{S}': f'an{S}', f'an{S}': f'to{S}'})
    X = np.zeros_like(V); info = {}
    for n in bn:
        if n[0] == 'f' and n[1].isdigit(): continue
        src = M[rev[n]][0]; dst = B[n].p
        core = n in ('pelvis', 'spine', 'chest', 'neck', 'head', 'clL', 'clR')
        if core: src, dst = hipm, O                      # 몸통은 비율을 건드리지 않는다
        A = np.eye(3) * s
        if n in nxt and not core:
            a = M[rev[nxt[n]]][0] - src; b = B[nxt[n]].p - dst
            d = a / np.linalg.norm(a); k = np.linalg.norm(b) / np.linalg.norm(a)
            if n[:2] == 'an': k = s
            A = s * np.eye(3) + (k - s) * np.outer(d, d)
            info[n] = round(float(k / s), 3)
        members = [n] + ([f'f{i}{k}{n[-1]}' for i in range(5) for k in 'abc'] if n[:2] == 'wr' else [])
        ww = W[:, [ix[m] for m in members]].sum(1)
        X += ww[:, None] * ((V - src) @ A.T + dst)
    # 손가락 뼈: 인체의 실제 마디 위치와 방향
    def mv(p, n):
        src = M[rev[n]][0]; return (p - src) * s + B[n].p
    for S, m in (('L', 'l'), ('R', 'r')):
        for i, fn in enumerate(('index', 'middle', 'ring', 'pinky', 'thumb')):
            P = [mv(M[f'{fn}_0{k}_{m}'][0], 'wr' + S) for k in (1, 2, 3)] + [mv(M[f'{fn}_03_{m}'][1], 'wr' + S)]
            par = B['wr' + S]
            for k in range(3):
                R = rot_between(par.R @ down, P[k + 1] - P[k]) @ par.R
                b = Bone(f'f{i}{"abc"[k]}{S}', par, par.R.T @ (P[k] - par.p), R); B[b.name] = b; par = b
    # 바닥에 발을 맞춘다
    fl = -(.05 + TH + SH + FOOT); lo = X[:13380, 1].min()
    return dict(V=X, vt=vt, F=F, FT=FT, FG=FG, W=W, bones=[B[n] for n in bn], names=bn, ix=ix, M=M, s=s, floor=fl, low=lo, stretch=info, J=J)

if __name__ == '__main__':
    H = human(macro())
    X = H['V'][:13380]
    print('배율', H['s'], '늘임', H['stretch']); print('바닥', H['floor'], '발바닥', H['low'], '정수리', X[:, 1].max(), '키', X[:, 1].max() - H['floor'])
    for b in H['bones'][:24]: print(b.name, b.p.round(3))
    assert abs(H['W'][:13380].sum(1) - 1).max() < 1e-6 and np.isfinite(X).all()
    for a, b in (('shL', 'elL'), ('elL', 'wrL'), ('hipL', 'knL'), ('knL', 'anL')):
        print(a, b, np.linalg.norm(H['bones'][H['ix'][a]].p - H['bones'][H['ix'][b]].p).round(4))
