import numpy as np
import skin, bosskit as K
from kit import *
spec, W, BONES = K.shape('brute')
SIZE = 512; SKINSIZE = 256; TAILS = []; HAIR = (.02, .02, .02); IRIS = (.1, .5, .6); MATS = ('a', 'c')
def build(b):
    O, R, r = K.grip(b, 'R', .35); print('쥠', O.round(3), R.round(2).tolist(), r, 'wr', b.B['wrR'].p.round(3)); P = []
    P.append(revolve('stick', [(.0003, -.16), (.018, -.16), (.018, .80), (.0003, .80)], O, R, 'a', {'wrR': 1}, 'outfit', 12))
    d = R[:, 1]; P.append(revolve('fl', [(.0003, -.22), (.03, -.22), (.03, .22), (.0003, .22)], O + d * .76, np.stack([R[:, 1], R[:, 2], R[:, 0]], 1), 'a', {'wrR': 1}, 'outfit', 12))
    for s in (1, -1): P.append(revolve('tank%d' % s, [(.0003, .02), (.07, .03), (.07, .45), (.0003, .50)], np.array([.085 * s, 0, -.27]), np.eye(3), 'a', {'chest': 1}, 'outfit', 16))
    P.append(revolve('helm', [(.0003, -.15), (.1, -.11), (.15, 0), (.1, .11), (.0003, .15)], np.array([0, .64, .03]), np.eye(3), 'c', {'head': 1}, 'outfit', 20))
    return P
def material(mt, c, m): z = np.zeros(c['d'].shape); return dict(col=z[..., None] + ([.4, .2, .1] if mt == 'a' else [.1, .4, .5]), rough=z + .6, metal=z, h=z)
def finish(*a): pass
