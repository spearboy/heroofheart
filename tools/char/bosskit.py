"""빌런 열 명이 함께 쓰는 제작 도구: 체형, 두꺼운 옷, 투구, 무기, 금속 장식, 속성 발광, 검은 심장 문양, 재질. 쓰는 법은 README 의 '빌런 만들기'"""
import numpy as np
import mh, skin
from kit import *

# ───────────────────────── 체형 ─────────────────────────
def _spec(macro, body, pairs=()):
    s = mh.macro(**macro); s.update(body)
    for k, w in pairs: s.update(mh.lr(k, w))
    return s
HEADIN = {'head/head-scale-vert-decr': .5, 'head/head-scale-horiz-decr': .6, 'head/head-scale-depth-decr': .8}      # 투구나 가면 안에 들어가는 작은 머리
SHAPES = {   # 이름: (변형, 골반 너비 W, 뼈 길이 BONES). 머리끝까지의 키는 1.75~1.9m 사이로 맞춘다
    'brute': (lambda: _spec(dict(sex=1, muscle=1., weight=.86, race=(.7, .15, .15), ideal=.6), {'torso/torso-vshape-incr': .35, 'torso/torso-scale-horiz-incr': 1.1, 'torso/torso-scale-depth-incr': .9, 'torso/measure-shoulder-dist-incr': 1., 'torso/torso-muscle-dorsi-incr': .8, 'torso/torso-muscle-pectoral-incr': .5, 'neck/neck-scale-horiz-incr': .8, 'neck/neck-scale-depth-incr': .6, 'neck/neck-scale-vert-decr': .6, 'hip/hip-scale-horiz-incr': .6, **HEADIN},
        (('arms/*-upperarm-muscle-incr', .9), ('arms/*-upperarm-shoulder-muscle-incr', .8), ('arms/*-lowerarm-muscle-incr', 1.), ('arms/*-lowerarm-scale-horiz-incr', .6), ('arms/*-lowerarm-scale-depth-incr', .6), ('legs/*-upperleg-muscle-incr', .7), ('legs/*-lowerleg-muscle-incr', .7), ('hands/*-hand-scale-incr', .9), ('hands/*-hand-fingers-diameter-incr', .9), ('ears/*-ear-scale-decr', 1.), ('ears/*-ear-wing-decr', 1.))), 1.35, dict(UA=.325, FA=.305, TH=.365, SH=.350)),
    'lean': (lambda: _spec(dict(sex=1, muscle=.42, weight=.22, race=(.8, .2, 0), ideal=.6), {'torso/torso-scale-depth-decr': .35, 'torso/torso-scale-horiz-decr': .15, 'torso/measure-shoulder-dist-incr': .35, 'neck/neck-scale-vert-incr': .5, **HEADIN}, (('hands/*-hand-scale-incr', .35), ('hands/*-hand-fingers-length-incr', .8), ('ears/*-ear-scale-decr', 1.), ('ears/*-ear-wing-decr', 1.))), .92, dict(UA=.330, FA=.320, TH=.465, SH=.460)),
    'lord': (lambda: _spec(dict(sex=1, muscle=.82, weight=.46, race=(.7, .3, 0), ideal=1), {'torso/torso-vshape-incr': .75, 'torso/torso-scale-horiz-incr': .35, 'torso/measure-shoulder-dist-incr': .7, 'torso/torso-muscle-dorsi-incr': .4, 'neck/neck-scale-horiz-incr': .3, 'head/head-scale-vert-decr': .3, 'head/head-scale-horiz-decr': .3, 'head/head-scale-depth-decr': .4}, (('hands/*-hand-scale-incr', .4), ('ears/*-ear-scale-decr', .8), ('ears/*-ear-wing-decr', 1.))), 1.1, dict(UA=.305, FA=.285, TH=.445, SH=.440)),
    'lady': (lambda: _spec(dict(sex=0, muscle=.55, weight=.34, race=(.7, .3, 0), ideal=1), {'torso/measure-waist-circ-decr': .5, 'torso/measure-shoulder-dist-incr': .3, 'neck/neck-scale-vert-incr': .5, 'neck/neck-scale-horiz-decr': .2, 'hip/hip-scale-horiz-incr': .25, 'head/head-oval': .4, 'head/head-scale-vert-decr': .2, 'head/head-scale-depth-decr': .4}, (('hands/*-hand-fingers-length-incr', .4), ('ears/*-ear-scale-decr', .8), ('ears/*-ear-wing-decr', 1.))), 1.0, dict(UA=.295, FA=.280, TH=.465, SH=.455)),
}
def shape(name, **more):
    """캐릭터 파일 맨 위에서: spec, W, BONES = shape('brute', **{'torso/…': .5})"""
    f, w, bones = SHAPES[name]; return (lambda: {**f(), **more}), w, bones

# ───────────────────────── 손 ─────────────────────────
def _curl(b, S, g=.85):
    """게임이 주먹을 쥔 손가락 마디 위치(models.js drive 와 같은 계산). 돌려주는 값 (4, 4, 3): 손가락마다 a b c 끝"""
    B = b.B; s = -1 if S == 'L' else 1; out = []
    for i in range(4):
        T, p = B['wr' + S].R, B['wr' + S].p; q = []
        for k, w in zip('abc', (g * .95 - .1, g * 1.05, g * .7)):
            x = B[f'f{i}{k}{S}']; par = x.parent; r0 = par.R.T @ x.R; p = p + T @ (par.R.T @ (x.p - par.p)); c, n = cos(s * w), sin(s * w); T = T @ np.array([[c, -n, 0], [n, c, 0], [0, 0, 1]]) @ r0; q.append(p)
            if k == 'b': L = np.linalg.norm(B[f'f{i}c{S}'].p - x.p)
        out.append(q + [p - T[:, 1] * L * .85])
    return np.array(out)
def grip(b, S='R', tilt=0., roll=0.):
    """주먹이 쥐는 자루: (중심, 틀(열: 옆, 자루 방향, 앞), 알맞은 반지름). 자루 방향은 엄지 쪽(팔을 내리면 앞). tilt 만큼 손끝 쪽으로 기운다(라디안)"""
    J = _curl(b, S); R = b.B['wr' + S].R; c = []; r = []
    for q in J:                                                             # 손가락마다 마디 넷을 지나는 원
        x = (q - q[0]) @ R[:, :2]; A = np.c_[2 * x, np.ones(4)]; s = np.linalg.lstsq(A, (x ** 2).sum(1), rcond=None)[0]; c.append(q[0] + R[:, :2] @ s[:2]); r.append(np.sqrt(s[2] + s[:2] @ s[:2]))
    c = np.array(c); O = c.mean(0); ax = unit(c[0] - c[3]); ax = unit(ax * cos(tilt) - R[:, 1] * sin(tilt)); x = unit(np.cross(ax, -R[:, 1])); z = np.cross(x, ax); x, z = x * cos(roll) + z * sin(roll), z * cos(roll) - x * sin(roll); return O, np.stack([x, ax, z], 1), float(np.mean(r))
