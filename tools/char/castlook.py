"""배우마다 다른 값: 얼굴 생김(인체 변형), 살빛, 눈썹, 주름, 머리 모양. cast.py 가 읽는다. 다섯 영웅의 얼굴 값은 영웅 모델(hero0, zephyra, kazen, kardon, seleine)에서 얼굴 몫만 옮겼다"""
import numpy as np, mh, hero0, zephyra, kazen, kardon, seleine
from kit import *
lin = lambda h: np.array([(lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)])
LINE = [0, .22, .45, .62, .85, 1.05, 1.28, 1.6, 2.1, pi], [.7085, .7110, .7150, .7090, .6880, .6690, .6330, .640, .605, .570]                 # 남자의 머리선: 둘레 각 → 높이(애셔의 눈 높이 기준). 관자놀이에서 조금 파이고 귀 앞까지 내려온다
LADY = [0, .25, .50, .75, 1.0, 1.2, 1.4, 1.6, 2.1, pi], [.7120, .7125, .7080, .6960, .6780, .6600, .6380, .640, .605, .575]                     # 여자의 머리선: 둥글다
def macro(sex, race, t={}, two={}, muscle=.58, weight=.46, ideal=.7, age='young'):
    """체형 값에 얼굴 변형을 더한다. two: 좌우 한 쌍인 변형"""
    s = mh.macro(sex, age, muscle, weight, race, ideal); s.update(t); [s.update(mh.lr(k, w)) for k, w in two.items()]; return s
MAN, LADYB = macro(1, (.45, .40, .15)), macro(0, (.45, .40, .15), muscle=.42, weight=.42, ideal=.8)                                  # people.py 의 시민 몸 둘
BASE = dict(fem=0., old=.12, blush=1., ring=.8, liner=.5, freck=0., stubble=.5, eyew=1.2, browline=(.0178, .0052, .0056), browth=.0042, browx=(.0095, .0555), brows=34, browp=.60, lash=(.85, .42), moles=2, line=LINE, scalp=.95, brim=0.)
LOOK = {}
def actor(name, skin, hair, iris, lip, head, tone=.96, age=0., **k):
    """head: 얼굴(영웅은 제 모델의 값 그대로), age: 늙은 체형을 얼마나 섞는가(볼이 처지고 눈이 꺼진다)"""
    old = {(q.replace('-young', '-old') if 'macrodetails' in q else q): w for q, w in head.items() if 'proportions' not in q}
    LOOK[name] = {**BASE, 'body': MAN, 'lady': LADYB, 'heads': [(head, 1.)] + [(old, age)] * (age > 0), 'tone': lin(skin) * tone, 'hair': np.array(hair), 'browc': np.array(k.pop('brow', hair)), 'iris': lin(iris) * k.pop('bright', 1.1), 'lip': lin(lip) * .78, **k}

bare = lambda s, *out: {k: v for k, v in s.items() if not any(o in k for o in out)}                                 # 몸에서 못 쓰는 변형을 뺀다
NECK = 'neck/', 'head-trans', 'torso/', 'breast/'
# 애셔: 서른둘. 각진 턱, 높은 광대, 깊은 눈매. 불에 타기 전이라 흉터가 없다
actor('asher', '#cd9f81', (.022, .0155, .0125), '#6a3312', '#a8685a', bare(hero0.spec(), *NECK), tone=.90, old=.14, stubble=.70, browth=.0050, brows=42, browp=.7, browline=(.0166, .0056, .0050))
# 아자르: 스물셋. 형님을 따르던 어린 티가 남은 얼굴. 둥근 볼과 큰 눈, 넓은 코와 도톰한 입술
actor('azar', '#cf9468', (.016, .0110, .0090), '#4a2410', '#a06050', macro(1, (.45, .25, .30),
      {'head/head-oval': .45, 'head/head-round': .25, 'head/head-age-decr': .45, 'head/head-fat-decr': .10, 'chin/chin-width-decr': .25, 'chin/chin-height-decr': .15, 'chin/chin-prominent-decr': .1, 'chin/chin-jaw-drop-decr': .2, 'nose/nose-width2-incr': .1, 'nose/nose-hump-incr': .25, 'nose/nose-scale-vert-decr': .1, 'nose/nose-point-up': .1,
       'mouth/mouth-lowerlip-volume-incr': .45, 'mouth/mouth-upperlip-volume-incr': .40, 'mouth/mouth-cupidsbow-incr': .3, 'eyebrows/eyebrows-trans-down': .25, 'eyebrows/eyebrows-angle-up': .12, 'eyebrows/eyebrows-trans-forward': .15},
      {'cheek/*-cheek-bones-incr': .15, 'cheek/*-cheek-volume-incr': .12, 'eyes/*-eye-scale-incr': .42, 'eyes/*-eye-height2-incr': .15, 'eyes/*-eye-corner2-down': .12, 'ears/*-ear-wing-incr': .25}, .55, .40, .9), old=.03, stubble=.25, browth=.0044, brows=38, browp=.6, lash=(1., .5), blush=1.1, browline=(.0168, .0036, .0052))
# 네크로스: 심장이 석 달 남은 다정한 노인. 꺼진 볼, 처진 눈꼬리, 큰 귀와 코
actor('necros', '#d2bdae', (.40, .375, .345), '#4a5a62', '#a8807a', macro(1, (.85, .15, 0),
      {'head/head-oval': .35, 'head/head-fat-decr': .75, 'head/head-scale-vert-incr': .15, 'head/head-scale-horiz-decr': .15, 'chin/chin-prominent-incr': .15, 'chin/chin-width-decr': .25, 'nose/nose-hump-incr': .35, 'nose/nose-scale-vert-incr': .25, 'nose/nose-point-down': .25, 'nose/nose-width2-decr': .2, 'mouth/mouth-upperlip-volume-decr': .5, 'mouth/mouth-lowerlip-volume-decr': .35, 'mouth/mouth-angles-up': .25, 'eyebrows/eyebrows-angle-up': .30, 'eyebrows/eyebrows-trans-forward': .25, 'forehead/forehead-temple-decr': .5},
      {'cheek/*-cheek-bones-incr': .45, 'cheek/*-cheek-inner-decr': .75, 'cheek/*-cheek-volume-decr': .7, 'eyes/*-eye-corner2-down': .45, 'eyes/*-eye-bag-incr': .5, 'eyes/*-eye-push1-in': .2, 'ears/*-ear-scale-incr': .35, 'ears/*-ear-lobe-incr': .6}), tone=.86, age=.9, old=1., ring=1.1, blush=.8, stubble=.22, browth=.0050, browp=.35, brows=34, lash=(.6, .3), liner=.2, brim=.35, scalp=.55, bright=.9, browline=(.0185, .0040, .0085))
# 제피라: 스물다섯. 갸름한 턱, 높은 광대, 치켜 올라간 눈
actor('zephyra', '#cfa58c', (.150, .030, .014), '#7a4a14', '#a8323a', bare(zephyra.spec(), *NECK), fem=.8, old=0., brow=(.075, .020, .012), stubble=0., line=LADY, ring=.38, blush=1.1, freck=.55, liner=1., lash=(1.15, .5), browline=(.0182, .0066, .0042), browth=.0034, brows=36)
# 카젠: 스물여덟. 꺼진 볼, 반듯하고 날카로운 턱
actor('kazen', '#c4987b', (.0125, .0120, .0140), '#23506e', '#9a6454', bare(kazen.spec(), *NECK), tone=.80, old=.12, stubble=.45, browth=.0042, brows=36, browline=(.0162, .0052, .0040), bright=1.25)
# 카르돈: 마흔셋의 형사. 네모난 턱, 눌린 코, 잠 못 잔 눈 밑
actor('kardon', '#bd9073', (.034, .0235, .0175), '#31504c', '#8e5a4c', {**bare(kardon.spec(), *NECK, 'head-scale', 'ears/'), **mh.lr('eyes/*-eye-bag-incr', .55), **mh.lr('cheek/*-cheek-inner-decr', .25), 'nose/nose-curve-convex': .2, 'mouth/mouth-angles-down': .15}, age=.28, old=.48, ring=1.25, stubble=1.15, browth=.0056, brows=44, browp=.7, browline=(.0164, .0036, .0052), bright=1.2, seed=4, line=(LINE[0], [.7135, .7180, .7260, .7230, .6960, .6720, .6330, .640, .605, .570]))
# 셀레인: 서른다섯. 길고 갸름한 얼굴, 큰 눈, 얇은 코
actor('seleine', '#d8b7a8', (.0115, .0165, .0430), '#414a66', '#a9605f', bare(seleine.spec(), *NECK), tone=.86, age=.07, fem=.35, old=.13, brow=(.020, .019, .030), stubble=0., line=LADY, ring=.55, blush=.9, liner=.8, lash=(1.05, .45), browline=(.0186, .0056, .0048), browth=.0032, brows=32, bright=1.2, moles=1, sink=.012)  # sink: 목까지 단추를 채운 셔츠라, 몸을 숙여도 앞가슴이 옷을 뚫지 않게 깊이 물린다

# 카이론: 쉰여덟의 경찰청장. 반듯하게 각진 얼굴, 얇은 입술, 말끔히 면도한 턱
actor('kairon', '#e6b48f', (.56, .54, .50), '#3d4a58', '#a4685c', macro(1, (.90, .10, 0),
      {'head/head-rectangular': .45, 'head/head-oval': .20, 'chin/chin-cleft-incr': .25, 'chin/chin-prominent-incr': .25, 'nose/nose-hump-incr': .15, 'nose/nose-width2-decr': .35, 'nose/nose-scale-vert-incr': .15, 'mouth/mouth-upperlip-volume-decr': .45, 'mouth/mouth-lowerlip-volume-decr': .30, 'mouth/mouth-scale-horiz-incr': .10, 'eyebrows/eyebrows-trans-down': .20, 'forehead/forehead-temple-decr': .20},
      {'cheek/*-cheek-bones-incr': .30, 'cheek/*-cheek-inner-decr': .25, 'eyes/*-eye-height2-decr': .15}, .55, .50, .8), tone=.90, age=.45, old=.60, brow=(.26, .245, .22), stubble=.10, ring=.7, browline=(.0168, .0034, .0040), brim=.25, hat=.683, seed=5)
# 벨라도르: 마흔하나의 서커스 단장. 긴 턱, 높이 치켜 올라간 눈썹, 늘 웃는 입꼬리
actor('belador', '#e6b48f', (.022, .0130, .0135), '#4a3420', '#a85a58', macro(1, (.60, .20, .20),
      {'head/head-diamond': .35, 'head/head-oval': .30, 'chin/chin-prominent-incr': .35, 'chin/chin-height-incr': .15, 'chin/chin-width-decr': .25, 'nose/nose-scale-vert-incr': .10, 'nose/nose-curve-concave': .15, 'nose/nose-width2-decr': .25, 'mouth/mouth-scale-horiz-incr': .25, 'mouth/mouth-angles-up': .35, 'eyebrows/eyebrows-angle-up': .20},
      {'cheek/*-cheek-bones-incr': .45, 'cheek/*-cheek-inner-decr': .20, 'eyes/*-eye-corner2-up': .15, 'eyes/*-eye-scale-incr': .15}, .50, .42, .8), age=.15, old=.32, stubble=.35, liner=.85, browth=.0034, brows=34, browline=(.0188, .0098, .0076), brim=.20, seed=6)
# 리오: 스물넷의 곡예사. 곱슬머리, 보조개, 선한 눈
actor('rio', '#cb9a78', (.046, .0210, .0150), '#4a3018', '#a8685c', macro(1, (.60, .15, .25),
      {'head/head-oval': .40, 'head/head-age-decr': .20, 'chin/chin-prominent-incr': .15, 'chin/chin-cleft-incr': .20, 'nose/nose-width2-decr': .15, 'nose/nose-curve-convex': .15, 'mouth/mouth-angles-up': .25, 'mouth/mouth-lowerlip-volume-incr': .30, 'mouth/mouth-dimples-in': .40, 'eyebrows/eyebrows-trans-down': .10},
      {'eyes/*-eye-scale-incr': .28, 'cheek/*-cheek-bones-incr': .28}, .62, .42, 1.), old=.05, stubble=.45, browth=.0046, brows=38, browline=(.0172, .0042, .0052), seed=7)
# 로즐린: 서른여덟의 여왕. 높은 광대, 치켜 올라간 눈꼬리, 검붉은 입술
actor('roselin', '#f3d6c2', (.0165, .0085, .0115), '#3f4a3a', '#8e1525', macro(0, (.85, .15, 0),
      {'head/head-oval': .60, 'head/head-invertedtriangular': .20, 'chin/chin-width-decr': .40, 'chin/chin-prominent-incr': .10, 'nose/nose-scale-vert-incr': .10, 'nose/nose-width2-decr': .45, 'nose/nose-point-width-decr': .40, 'mouth/mouth-upperlip-volume-incr': .35, 'mouth/mouth-lowerlip-volume-incr': .35, 'mouth/mouth-cupidsbow-incr': .50, 'eyebrows/eyebrows-angle-up': .20, 'eyebrows/eyebrows-trans-up': .10},
      {'cheek/*-cheek-bones-incr': .65, 'cheek/*-cheek-inner-decr': .25, 'eyes/*-eye-scale-incr': .35, 'eyes/*-eye-corner2-up': .35}, .45, .42, 1.), tone=.76, fem=1., age=.10, old=.16, line=LADY, stubble=0., ring=.45, blush=.7, liner=1., lash=(1.2, .5), browline=(.0184, .0092, .0062), browth=.0030, brows=36, moles=1, seed=8)
# 볼가: 마흔여섯의 뱃사공. 부러졌다 붙은 코, 바람에 튼 볼, 덥수룩한 수염
actor('volga', '#b8835e', (.070, .0530, .0400), '#4a5a5c', '#8e5a4c', macro(1, (.75, .10, .15),
      {'head/head-square': .35, 'head/head-fat-incr': .15, 'chin/chin-width-incr': .30, 'chin/chin-bones-incr': .30, 'nose/nose-volume-incr': .40, 'nose/nose-width2-incr': .40, 'nose/nose-hump-incr': .35, 'nose/nose-trans-in': .25, 'nose/nose-flaring-incr': .30, 'mouth/mouth-scale-horiz-incr': .20, 'eyebrows/eyebrows-trans-down': .35, 'eyebrows/eyebrows-trans-forward': .35},
      {'cheek/*-cheek-bones-incr': .40, 'eyes/*-eye-scale-decr': .20, 'eyes/*-eye-bag-incr': .40, 'eyes/*-eye-height2-decr': .20}, .72, .60, .6), age=.30, old=.55, blush=1.4, stubble=1.1, browth=.0058, brows=46, browp=.7, browline=(.0160, .0028, .0050), webp=60, beard=dict(n=340, len=.030, lip=.016), seed=9)
# 바르곤: 마흔의 대장장이. 네모난 턱, 넓은 코, 불에 그을린 살
actor('vargon', '#a56a45', (.0235, .0160, .0120), '#3a2212', '#7e4a3e', macro(1, (.35, .15, .50),
      {'head/head-square': .50, 'chin/chin-width-incr': .45, 'chin/chin-bones-incr': .50, 'chin/chin-prognathism-incr': .15, 'nose/nose-width2-incr': .45, 'nose/nose-volume-incr': .35, 'nose/nose-flaring-incr': .40, 'mouth/mouth-lowerlip-volume-incr': .35, 'eyebrows/eyebrows-trans-forward': .55, 'eyebrows/eyebrows-trans-down': .25},
      {'cheek/*-cheek-bones-incr': .30, 'eyes/*-eye-scale-decr': .10}, .90, .62, .6), tone=1.18, age=.18, old=.42, blush=1.2, stubble=1.2, browth=.0056, brows=44, browline=(.0158, .0026, .0046), beard=dict(n=330, len=.019, lip=.011), seed=10)
# 그라흐: 예순셋의 감옥선 선장. 붉은 코와 볼, 허연 수염
actor('grach', '#e0b49a', (.55, .575, .590), '#3f5a6a', '#a4685c', macro(1, (1., 0, 0),
      {'head/head-round': .30, 'head/head-square': .25, 'nose/nose-volume-incr': .50, 'nose/nose-point-width-incr': .40, 'nose/nose-curve-convex': .25, 'chin/chin-width-incr': .30, 'mouth/mouth-angles-down': .20, 'eyebrows/eyebrows-trans-forward': .40, 'eyebrows/eyebrows-trans-down': .30},
      {'cheek/*-cheek-volume-incr': .25, 'eyes/*-eye-scale-decr': .15, 'eyes/*-eye-bag-incr': .50, 'eyes/*-eye-corner2-down': .20, 'ears/*-ear-scale-incr': .25}, .70, .68, .5), age=.65, old=.80, blush=1.9, stubble=.35, browth=.0060, brows=46, browp=.5, browline=(.0166, .0026, .0060), brim=.25, webp=60, beard=dict(n=320, len=.046, lip=.021), scalp=.75, hat=.683, seed=12)
# 모르텐: 쉰넷의 검시관. 길고 마른 얼굴, 얇은 입술, 넓어진 이마
actor('morten', '#e9c9ad', (.250, .240, .232), '#4a5248', '#a47a70', macro(1, (.70, .30, 0),
      {'head/head-rectangular': .40, 'head/head-oval': .25, 'head/head-fat-decr': .55, 'chin/chin-height-incr': .20, 'chin/chin-width-decr': .20, 'nose/nose-scale-vert-incr': .30, 'nose/nose-width2-decr': .40, 'nose/nose-point-down': .20, 'mouth/mouth-upperlip-volume-decr': .50, 'mouth/mouth-lowerlip-volume-decr': .30, 'mouth/mouth-angles-down': .20, 'eyebrows/eyebrows-angle-down': .15},
      {'cheek/*-cheek-inner-decr': .50, 'cheek/*-cheek-bones-incr': .30, 'ears/*-ear-scale-incr': .20}, .42, .34, .7), tone=.86, age=.38, old=.55, blush=.7, ring=1.05, stubble=.25, brow=(.15, .140, .130), browth=.0040, browline=(.0174, .0034, .0048), line=(LINE[0], [.7210, .7260, .7350, .7320, .7030, .6740, .6330, .640, .605, .570]), scalp=.8, seed=13)
# 오르비아: 일흔하나의 천문대장. 웃음 주름이 깊은 둥근 얼굴, 틀어 올린 백발
actor('orbia', '#f0d2bc', (.62, .600, .625), '#5a5240', '#b07a74', macro(0, (.60, .40, 0),
      {'head/head-round': .35, 'chin/chin-height-decr': .20, 'nose/nose-point-width-incr': .20, 'mouth/mouth-angles-up': .55, 'mouth/mouth-upperlip-volume-decr': .20, 'eyebrows/eyebrows-trans-up': .20},
      {'eyes/*-eye-corner2-down': .30, 'eyes/*-eye-bag-incr': .25, 'cheek/*-cheek-volume-incr': .10, 'ears/*-ear-lobe-incr': .40}, .35, .45, .7), tone=.90, fem=1., age=.68, old=.62, line=LADY, brow=(.34, .325, .320), stubble=0., blush=1.2, ring=.7, liner=.35, lash=(.8, .35), browth=.0032, browp=.4, browline=(.0200, .0062, .0070), scalp=.8, seed=14)
# 오딜: 일흔여섯의 할머니(게임에서 만나는 시민 31번의 몸과 살빛). 손주를 잃은 눈, 처진 볼, 작게 틀어 올린 흰머리
actor('odil', '#cf9468', (.50, .485, .468), '#4a4034', '#a06a62', macro(0, (.65, .20, .15),
      {'head/head-round': .25, 'nose/nose-hump-incr': .25, 'nose/nose-width2-incr': .20, 'chin/chin-prominent-incr': .20, 'mouth/mouth-upperlip-volume-decr': .45, 'mouth/mouth-lowerlip-volume-decr': .25},
      {'eyes/*-eye-corner2-down': .40, 'eyes/*-eye-bag-incr': .45, 'cheek/*-cheek-volume-decr': .15, 'ears/*-ear-lobe-incr': .50}, .35, .50, .6), fem=1., age=.85, old=.90, line=LADY, brow=(.30, .285, .270), stubble=0., blush=1.2, ring=1., liner=.2, lash=(.6, .3), browth=.0034, browp=.4, browline=(.0192, .0040, .0090), scalp=.8, seed=15)
CHILD = {'head/head-age-decr': 1., 'head/head-round': .35, 'chin/chin-height-decr': .50, 'chin/chin-width-decr': .25, 'chin/chin-jaw-drop-decr': .40, 'nose/nose-scale-vert-decr': .40, 'nose/nose-scale-horiz-decr': .25, 'nose/nose-scale-depth-decr': .30, 'nose/nose-hump-decr': .30, 'nose/nose-point-up': .30, 'mouth/mouth-scale-horiz-decr': .35, 'forehead/forehead-scale-vert-incr': .25, 'forehead/forehead-nubian-incr': .25, 'mouth/mouth-angles-up': .10}
CHEEK = {'eyes/*-eye-scale-incr': .80, 'eyes/*-eye-height2-incr': .15, 'cheek/*-cheek-volume-incr': .40, 'cheek/*-cheek-bones-decr': .30}
# 미아: 여덟 살. 엄마(셀레인)의 눈빛과 남색 머리
actor('mia', '#dfbfae', (.0125, .0180, .0460), '#414a66', '#c07a76', macro(0, (.60, .40, 0), {**CHILD, 'mouth/mouth-lowerlip-volume-incr': .25}, CHEEK, .35, .42, .8), tone=.88, fem=.3, old=0., line=LADY, brow=(.020, .020, .032), stubble=0., ring=.2, blush=1.5, freck=.25, liner=.45, lash=(1.05, .45), browline=(.0200, .0040, .0050), browth=.0028, brows=28, browp=.45, bright=1.4, moles=0, seed=16)
# 아이: 일곱 살 사내아이
actor('kid', '#d9b294', (.046, .0230, .0135), '#4a3018', '#c07e72', macro(1, (.60, .15, .25), {**CHILD, 'ears/l-ear-wing-incr': .3, 'ears/r-ear-wing-incr': .3}, CHEEK, .35, .42, .8), fem=.3, old=0., stubble=0., ring=.2, blush=1.5, freck=.5, liner=.3, lash=(.95, .45), browline=(.0196, .0030, .0048), browth=.0032, brows=30, browp=.45, bright=1.3, moles=0, seed=17)

# ───────────────────────── 머리 모양 ─────────────────────────
def style(name, A, b, S, rng):
    from cast import scatter, grow, lay, tan_, AT, ring, cards, unit
    V3 = lambda *k: np.array(k, float); line = lambda Q: Q[:, 1] - np.interp(ring(Q), *A['line']); dv = lambda x, y, z: unit(V3(x, y, z)); ey = b.eye[1]; at = lambda x, y, o: (lambda p, q: p + q * o)(*b.front(x, y)); st = lambda *k: np.stack(np.broadcast_arrays(*k), -1); edge = lambda R: ss(0, .016, line(AT(b, S(R))))
    def crop(flow, vol, length, k=(.160, .138, .180, .085), rise=1., wob=.13, top=None, fall=3., w=1., baby=1., n=4):
        """짧은 머리 네 겹: 속머리, 겉머리, 성긴 다발, 머리선 잔머리. vol(지금 방향) 은 그 자리의 두께(m), length(뿌리) 는 길이(m)"""
        out = []
        for gap, wd, cols, lo, hi, up, n in ((k[0], .031, (0, 1), .15, .42, .0, min(n, 3)), (k[1], .022, (2, 3), .50, .95, .0030, n), (k[2], .017, (4, 5), .85, 1.18, .0070, n)):
            R = scatter(b, S, A, gap, rng, drop=-.0045, top=top); m = len(R); e = edge(R); q = rng.uniform(lo, hi, m); L = length(R) * rng.uniform(.75, 1.15, m); u = up * rise * rng.uniform(.2, 1., m) * ss(.008, .035, L)
            out.append(lay(S, grow(S, R, L, flow, lambda r, t: .0008 + vol(r) * q * lerp(.25 + .55 * e, 1, ss(0, .45, t)) + u * t ** 2, n, rng, wob, fall), rng.uniform(.8, 1.15, m) * wd * w * lerp(.62, 1, ss(.012, .040, L)), np.where((e < .55) | (L < .016), rng.choice((4, 5), m), rng.choice(cols, m)).astype(float), rng))
        R = scatter(b, S, A, k[3], rng, drop=.0045, top=top, mask=lambda d, Q: line(Q) < .012); m = len(R); z = rng.uniform(.3, 1, m); out.append(lay(S, grow(S, R, rng.uniform(.013, .024, m) * baby, flow, lambda r, t: .0004 + .0045 * z * t, 3, rng, wob * 1.6), rng.uniform(.010, .016, m), np.full(m, 6.), rng, roll=.5)); return out
    def lock(pts, n, spread, w, cols=(2, 3), seg=6, soft=.5, tip=.30):
        """한 뿌리에서 나와 끝이 모이는 다발. pts 는 지나는 점"""
        C = spline(np.array(pts), np.linspace(0, 1, seg + 1)); T = unit(np.gradient(C, axis=0)); O = unit(C - S.c); X = unit(np.cross(T, O)); P = []
        for i in range(n): u = (i - (n - 1) / 2) / max(n - 1, 1) * 2 + rng.normal(0, .15); t = np.linspace(0, 1, seg + 1)[:, None]; P.append(C + X * u * spread * lerp(1, tip, t) + O * rng.normal(0, .0022) * (1 - .5 * t) + X * rng.normal(0, .006) * t ** 2)
        P = np.array(P); return lay(S, P, rng.uniform(.8, 1.2, n) * w, rng.choice(cols, n).astype(float), rng, soft=soft, roll=.35)
    BACK = lambda R: .016 * ss(.05, -.45, R[:, 2]) * ss(-.62, -.15, R[:, 1]) * ss(.60, .30, R[:, 1])                          # 뒤통수는 옆보다 조금 길다
    away = lambda d, W: tan_(d - W, d)                                                                                 # 가마에서 멀어지는 쪽
    if name == 'asher':                                                                                               # 뒤로 빗어 넘긴 검은 머리. 앞머리 두 가닥이 이마로 흘러내렸다
        W = dv(.08, .72, -.69)
        def flow(d, t, R): up = (ss(.22, .55, R[:, 1]) * ss(-.80, -.45, R[:, 2]))[:, None]; s_ = np.where(R[:, 0] < .30, -1., 1.); return unit(lerp(unit(away(d, W) + st(0 * s_, -.55, -1.1 * ss(-.6, .2, R[:, 2]))), unit(st(s_ * .42, .15, -1.)), up))
        out = crop(flow, lambda r: .0030 + .0110 * ss(.30, .75, r[:, 1]) + .0070 * ss(.30, .75, r[:, 2]) * ss(.40, .62, r[:, 1]), lambda R: .012 + .053 * ss(.20, .50, R[:, 1]) + BACK(R), wob=.10, rise=.7)
        for x0, x1, y1, n, w in ((.010, -.016, ey + .030, 3, .010), (-.004, -.034, ey + .036, 3, .009)): out.append(lock([S(dv(x0 * 9, .74, .66), .010), at(x0 * .8, ey + .073, .017), at(lerp(x0, x1, .65), lerp(ey + .070, y1, .50), .013), at(x1, y1, .0040)], n, .0045, w, (3, 4, 5)))
        return out
    if name == 'azar':                                                                                                # 짧게 친 까만 머리. 정수리에서 앞으로 쏟아지고 끝이 삐죽하다
        W = dv(.12, .84, -.52); flow = lambda d, t, R: unit(away(d, W) + st(0 * d[:, 0], -.25, -.25 * ss(.6, .0, R[:, 1])))
        return crop(flow, lambda r: .0030 + .0095 * ss(.25, .75, r[:, 1]), lambda R: .014 + .024 * ss(.15, .60, R[:, 1]) + BACK(R), (.145, .124, .142, .080), rise=1.7, wob=.34, w=.92)
    if name == 'kazen':                                                                                               # 삐죽삐죽 선 검은 머리. 앞머리는 위로 솟았다가 한쪽 이마로 떨어진다
        W = dv(0, .78, -.62)
        def flow(d, t, R): up = (ss(.30, .62, R[:, 1]) * ss(-.80, -.35, R[:, 2]))[:, None]; return unit(lerp(unit(away(d, W) + st(0 * R[:, 0], -.45, -1.0 * ss(-.6, .2, R[:, 2]))), unit(st(.45 * np.sign(R[:, 0]) + .2, .25, -1.)), up))
        out = crop(flow, lambda r: .0030 + .0125 * ss(.30, .78, r[:, 1]), lambda R: .012 + .039 * ss(.22, .58, R[:, 1]) + BACK(R), (.155, .134, .155, .085), rise=2.3, wob=.30)
        for i in range(8): x = lerp(-.056, .050, i / 7) + rng.normal(0, .003); h = rng.uniform(.022, .034); o = S(dv(x * 8.5, .66 + rng.uniform(0, .10), .70), .006); out.append(lock([o, o + V3(x * .05, h * .62, .010), o + V3(x * .25 + .004, h * .95, -.002), o + V3(x * .45 + .012, h * 1.08, -.020)], 3, .0050, .013, (2, 3, 4), 5))
        for x0, x1, y1 in ((-.012, -.030, ey + .030), (-.030, -.048, ey + .020), (.006, -.014, ey + .044)): out.append(lock([S(dv(x0 * 9, .72, .68), .012), at(x0, ey + .076, .021), at(lerp(x0, x1, .7), lerp(ey + .074, y1, .5), .016), at(x1, y1, .0060)], 3, .0050, .011, (2, 3, 4)))
        return out
    if name == 'kardon':                                                                                              # 왼쪽 가르마를 대충 빗어 넘긴 갈색 머리. 이마가 조금 넓어졌다
        W = dv(.10, .76, -.64); part = .36
        def flow(d, t, R): up = (ss(.30, .55, R[:, 1]) * ss(-.80, -.40, R[:, 2]))[:, None]; s_ = R[:, 0] < part; return unit(lerp(unit(away(d, W) + st(0 * R[:, 0], -.6, -.9 * ss(-.6, .2, R[:, 2]))), unit(st(np.where(s_, -.85, .55), np.where(s_, .05, -.25), -.75)), up))
        out = crop(flow, lambda r: .0028 + .0090 * ss(.32, .78, r[:, 1]) + .0030 * ss(.3, .7, r[:, 2]) * ss(.4, .62, r[:, 1]), lambda R: .015 + .038 * ss(.22, .55, R[:, 1]) + BACK(R), (.160, .138, .180, .085), rise=1.1, wob=.20)
        out.append(lock([S(dv(-.05, .76, .64), .010), at(-.008, ey + .076, .015), at(-.020, ey + .064, .012), at(-.032, ey + .050, .0050)], 3, .0050, .010, (4, 5))); return out
    if name == 'seleine':                                                                                             # 턱까지 오는 남색 단발. 왼쪽 가르마에서 앞머리를 비껴 내렸다
        part = .26; low = b.chin[1] - .010
        def flow(d, t, R): s_ = np.where(R[:, 0] < part, -1., 1.); k = ss(.62, .30, d[:, 1])[:, None]; e = ss(.72, 1., t); return unit(lerp(unit(st(s_ * 1., .1, -.30 * ss(.1, .8, R[:, 2]) - .9 * ss(-.2, -.8, R[:, 2]))), unit(st(-.35 * e * d[:, 0], -1., -.10 * ss(.2, .8, R[:, 2]) - .35 * e * d[:, 2])), k))
        vol = lambda r: .0040 + .0130 * ss(.95, .35, r[:, 1]) + .0040 * ss(.1, -.8, r[:, 2]); out = []
        for gap, wd, cols, lo, hi in ((.168, .036, (0, 1), .35, .65), (.134, .030, (0, 1, 2, 3), .75, 1.02), (.190, .020, (2, 3, 4), .98, 1.15)):
            R = scatter(b, S, A, gap, rng, drop=-.004); R = R[(R[:, 1] > -.25) & ~((R[:, 2] > .30) & (R[:, 1] < .45))]; m = len(R); q = rng.uniform(lo, hi, m); e = edge(R); P = grow(S, R, np.full(m, .300), flow, lambda r, t: .0010 + vol(r) * q * lerp(.3 + .5 * e, 1, ss(0, .25, t)), 16, rng, .05, fall=1.18); o = []
            for z in P: c = np.nonzero(z[:, 1] < low + rng.uniform(-.006, .010))[0]; j = max(c[0] if len(c) else 16, 3); o.append(spline(z[:j + 1], np.linspace(0, 1, 8)))
            out.append(lay(S, np.array(o), rng.uniform(.85, 1.15, m) * wd, rng.choice(cols, m).astype(float), rng, soft=.85, roll=.07, tip=.10, v1=.60))
        for x0, x1, y1, w in ((.020, -.046, ey + .022, .013), (.012, -.054, ey + .006, .013), (.024, -.036, ey + .034, .012), (.004, -.060, ey - .012, .012)): out.append(lock([S(dv(x0 * 9, .80, .56), .009), at(x0 * .6, ey + .076, .015), at(lerp(x0, x1, .55), lerp(ey + .072, y1, .42), .013), at(x1, y1, .0085)], 4, .0070, w, (2, 3, 4), 7))
        for s_, y1 in ((1, ey - .030), (-1, ey - .040)): out.append(lock([S(dv(s_ * .60, .62, .52), .012), at(s_ * .066, ey + .032, .012), at(s_ * .071, ey - .004, .011), at(s_ * .067, y1, .010)], 4, .0060, .014, (2, 3, 4), 7))
        return out
    if name == 'necros':                                                                                              # 모자 밑으로 나온 성긴 은발. 귀 위를 지나 목덜미까지
        W = dv(0, .95, .30); flow = lambda d, t, R: unit(away(d, W) + st(0 * d[:, 0], -.35, -1.0 * ss(-.6, .3, R[:, 2])))
        return crop(flow, lambda r: .0028 + .0040 * ss(.1, -.7, r[:, 2]), lambda R: .026 + .020 * ss(.2, -.7, R[:, 2]), (.125, .105, .12, .070), rise=.8, top=.690, w=.85, baby=1.2)
    def tied(Td, lift=.014, hi=1., k=(.166, .134, .21), top=None):
        """뒤로 빗어 한 곳(Td 방향)에 모은 머리. 돌려주는 값 (띠들, 묶은 자리)"""
        tie = S(Td, lift); flow = lambda d, t, R: unit(Td * .135 + (tie - (S.c + d * .11))); out = []; arc = lambda R: np.arccos(clamp(R @ Td)) * .116 + .006
        for gap, wd, cols, a, z in ((k[0], .030, (0, 1), .0015, .0035), (k[1], .022, (2, 3), .0040, .0070), (k[2], .015, (4, 5), .0065, .0095)):
            R = scatter(b, S, A, gap, rng, drop=-.0045, top=top); R = R[arc(R) > .030]; m = len(R); q = rng.uniform(a, z, m) * hi; e = edge(R); out.append(lay(S, grow(S, R, arc(R) * rng.uniform(.88, 1.02, m), flow, lambda r, t: .0006 + q * lerp(.10 + .6 * e, 1, ss(0, .3, t)) + .6 * lift * ss(.72, 1, t), 5, rng, .05, fall=3.), rng.uniform(.85, 1.15, m) * wd, np.where(e < .5, rng.choice((4, 5), m), rng.choice(cols, m)).astype(float), rng, soft=.8, roll=.08, tip=.35))
        R = scatter(b, S, A, .070, rng, drop=.005, top=top, mask=lambda d, Q: (line(Q) < .010) & (d[:, 2] > -.25)); m = len(R); z = rng.uniform(.3, 1, m); out.append(lay(S, grow(S, R, rng.uniform(.020, .042, m), flow, lambda r, t: .0004 + .006 * z * t, 3, rng, .7), rng.uniform(.010, .015, m), np.full(m, 6.), rng, roll=.5)); return out, tie
    def tail(C, rad, n=44, w=(.020, .032), band=True):
        """말총: 지나는 점 C 를 따라 rad 만큼 부푼 다발과 묶은 끈"""
        C = spline(np.array(C), np.linspace(0, 1, 9)); T = unit(np.gradient(C, axis=0)); X = unit(np.cross(T, [0, 0, 1.]) + [1e-6, 0, 0]); X = np.where((X @ V3(1, 0, 0))[:, None] < 0, -X, X); Y = np.cross(T, X); t = np.linspace(0, 1, 9); rad = np.interp(t, [0, .12, .35, .7, 1], rad); P = []; N = []
        for i in range(n): a = rng.uniform(0, 2 * pi); q = (.35 + .65 * np.sqrt(rng.random())) * rng.uniform(.9, 1.12); w_ = .35 * sin(t * 5 + rng.uniform(0, 6)) * t; o = X * cos(a + w_)[:, None] + Y * sin(a + w_)[:, None]; e = rng.uniform(.70, 1.); P.append(spline(C + o * (rad * q)[:, None], t * e)); N.append(spline(o, t * e))
        out = [list(cards(np.array(P), unit(np.array(N)), rng.uniform(*w, n), rng.choice([1, 2, 3, 3, 4], n).astype(float), rng.random(n) < .5, tip=.5))]; a = np.linspace(0, 2 * pi, 9)
        for k in range(3 * band): o = X[0] * cos(a)[:, None] + Y[0] * sin(a)[:, None]; P = C[0] + T[0] * (.004 + .006 * k) + o * (.0155 - .001 * abs(k - 1)); out.append(list(cards(P[None], o[None], np.array([.012]), np.array([1.]), tip=0.)))
        return out
    def bun(c, ax, r, n=46, flat=.8):
        """쪽: 축 ax 를 돌아 감기는 띠들"""
        X = unit(np.cross(ax, [0, 1., .01])); Y = np.cross(ax, X); P = []; N = []
        for i in range(n): u = np.linspace(0, 1, 8); th = lerp(rng.uniform(.10, 1.3), rng.uniform(1.0, 2.1), u); ph = rng.uniform(0, 2 * pi) + rng.choice([1, 1, 1, -1]) * rng.uniform(1.4, 2.4) * u; o = (ax * cos(th)[:, None] * flat + (X * cos(ph)[:, None] + Y * sin(ph)[:, None]) * sin(th)[:, None]); P.append(c + o * r * rng.uniform(.86, 1.06)); N.append(o)
        for a in np.arange(5) * 1.26: th = np.linspace(-.55, .55, 8); o = ax * cos(th)[:, None] * flat + (X * cos(a) + Y * sin(a)) * sin(th)[:, None]; P.append(c + o * r * .97); N.append(o); n += 1                          # 가운데를 덮는 가닥
        return [list(cards(np.array(P), unit(np.array(N)), rng.uniform(.013, .021, n), rng.choice([0, 1, 2, 3], n).astype(float), rng.random(n) < .5, tip=.35))]
    wisp = lambda s_, y1, n=4, w=.010: lock([S(dv(s_ * .64, .68, .40), .006), S(dv(s_ * .80, .42, .48), .009), S(dv(s_ * .88, .06, .50), .010), S(dv(s_ * .87, lerp(.06, (y1 - S.c[1]) / .085, .5), .52), .011), S(dv(s_ * .80, (y1 - S.c[1]) / .085, .54), .013)], n, .0035, w, (4, 5), 7)     # 관자놀이에서 볼 옆으로 흘러내린 가닥
    if name == 'zephyra':                                                                                             # 높이 묶은 붉은 머리
        out, tie = tied(dv(0, .60, -.80)); out += tail([tie, tie + V3(0, .020, -.036), tie + V3(.004, -.018, -.070), tie + V3(.008, -.110, -.076), tie + V3(.004, -.210, -.058), tie + V3(-.004, -.285, -.054)], [.010, .021, .031, .027, .009]); return out + [wisp(1, ey - .062), wisp(-1, ey - .062)]
    if name == 'mia':                                                                                                 # 높이 묶은 남색 머리. 앞머리를 눈썹 위로 내렸다
        out, tie = tied(dv(0, .66, -.75)); out += tail([tie, tie + V3(0, .018, -.030), tie + V3(.004, -.006, -.056), tie + V3(.006, -.060, -.066), tie + V3(.002, -.110, -.056), tie + V3(-.004, -.150, -.048)], [.009, .019, .027, .024, .009], 40)
        for i in range(9): x = lerp(-.046, .046, i / 8) + rng.normal(0, .002); out.append(lock([S(dv(x * 7, .84, .54), .007), at(x * .85, ey + .078, .011), at(x, ey + .056, .010), at(x * 1.05, ey + .034 - .006 * abs(x / .046) + rng.normal(0, .002), .0060)], 3, .0055, .014, (2, 3, 4), 5))
        return out + [wisp(1, ey - .040), wisp(-1, ey - .040)]
    if name in ('orbia', 'odil'):                                                                                     # 뒤로 틀어 올린 백발
        out, tie = tied(dv(0, .42, -.91), .010, .8, top=None); return out + bun(tie + V3(0, .001, -.009), dv(0, .30, -.95), .034 if name == 'orbia' else .029) + [wisp(1, ey - .030, 2, .008), wisp(-1, ey - .022, 2, .008)]
    if name == 'roselin':                                                                                             # 검은 머리를 부풀려 틀어 올리고 관자놀이에 두 가닥을 내렸다
        out, tie = tied(dv(0, .30, -.95), .016, 2.0); out += bun(tie + V3(0, .005, -.012), dv(0, .25, -.97), .043, 62)
        for x0, x1, y1 in ((.018, -.050, ey + .034), (.010, -.058, ey + .022)): out.append(lock([S(dv(x0 * 9, .82, .54), .010), at(x0 * .5, ey + .077, .015), at(lerp(x0, x1, .6), lerp(ey + .074, y1, .40), .014), at(x1, y1, .010), S(dv(-.90, .20, .10), .008)], 5, .0075, .014, (2, 3), 8, tip=.6))
        return out + [wisp(1, ey - .085, 4, .010), wisp(-1, ey - .075, 4, .010)]
    if name == 'rio':                                                                                                 # 갈색 곱슬머리
        W = dv(.05, .84, -.52); flow = lambda d, t, R: unit(away(d, W) + st(0 * d[:, 0], -.15, .1 * ss(.3, .8, R[:, 2]))); out = []
        for gap, wd, cols, lo, hi in ((.170, .029, (0, 1), .20, .55), (.152, .020, (2, 3), .55, 1.0), (.180, .014, (3, 4), .85, 1.25)):
            R = scatter(b, S, A, gap, rng, drop=-.003); m = len(R); q = rng.uniform(lo, hi, m); e = edge(R); L = (.016 + .040 * ss(.05, .55, R[:, 1])) * rng.uniform(.8, 1.2, m); P = grow(S, R, L, flow, lambda r, t: .0010 + (.0040 + .0190 * ss(.10, .70, r[:, 1])) * q * lerp(.3 + .5 * e, 1, ss(0, .4, t)), 6, rng, .45); d = unit(P - S.c); T = unit(np.gradient(P, axis=1)); X = np.cross(T, d); t = np.linspace(0, 1, 7); f = rng.uniform(.9, 1.5, m)[:, None] * 2 * pi * t + rng.uniform(0, 6, m)[:, None]; am = (.0052 * ss(0, .3, t) * np.minimum(L / .045, 1)[:, None])[..., None]
            out.append(lay(S, P + X * am * np.sin(f)[..., None] + d * am * (.6 + .6 * np.cos(f))[..., None], rng.uniform(.8, 1.15, m) * wd, rng.choice(cols, m).astype(float), rng, soft=.45, roll=.5))
        return out
    if name == 'kid':                                                                                                 # 덥수룩한 갈색 머리
        W = dv(.10, .84, -.52); flow = lambda d, t, R: unit(away(d, W) + st(0 * d[:, 0], -.25, 0 * d[:, 0]))
        return crop(flow, lambda r: .0035 + .0100 * ss(.05, .70, r[:, 1]), lambda R: .020 + .026 * ss(.05, .60, R[:, 1]), (.145, .125, .150, .075), rise=1.2, wob=.30)
    if name == 'morten':                                                                                              # 성긴 잿빛 머리를 옆으로 빗어 넘겼다
        W = dv(.10, .76, -.64); part = .40
        def flow(d, t, R): up = (ss(.34, .58, R[:, 1]) * ss(-.80, -.40, R[:, 2]))[:, None]; s_ = R[:, 0] < part; return unit(lerp(unit(away(d, W) + st(0 * R[:, 0], -.6, -.9 * ss(-.6, .2, R[:, 2]))), unit(st(np.where(s_, -.95, .55), np.where(s_, .05, -.25), -.60)), up))
        return crop(flow, lambda r: .0026 + .0058 * ss(.32, .78, r[:, 1]), lambda R: .016 + .046 * ss(.25, .58, R[:, 1]) + BACK(R), (.155, .132, .170, .075), rise=.5, wob=.10)
    # 모자를 쓰거나 바싹 깎은 사람들: 모자 밑으로 보이는 옆과 뒤만
    W = dv(0, .95, .10); flow = lambda d, t, R: unit(away(d, W) + st(0 * d[:, 0], -.45, -1.0 * ss(-.6, .3, R[:, 2])))
    ln, v_, top = {'kairon': (.018, .0032, .692), 'belador': (.022, .0045, .692), 'volga': (.022, .0045, .672), 'vargon': (.006, .0014, None), 'grach': (.030, .0070, .692)}[name]
    if name == 'vargon': return [lay(S, grow(S, (R := scatter(b, S, A, .065, rng, drop=.004, mask=lambda d, Q: line(Q) < .014)), np.full(len(R), .009), flow, lambda r, t: .0004 + .0016 * t, 2, rng, .3), np.full(len(R), .010), np.full(len(R), 6.), rng, roll=.3)]      # 바싹 깎은 머리는 그린 것으로 충분하다. 머리선만 잔털로 흐린다
    return crop(flow, lambda r: v_ * (1 + .5 * ss(0, -.7, r[:, 2])), lambda R: ln * (1 + .6 * ss(.2, -.7, R[:, 2])), (.125, .105, .12, .070) if ln > .015 else (.30, .125, .110, .070), rise=.5, top=top, w=.85 if ln > .015 else .62, baby=1. if ln > .01 else .4, n=4 if ln > .01 else 2)
