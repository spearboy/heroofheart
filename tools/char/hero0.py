"""애셔: 체형과 얼굴"""
import mh
lr = mh.lr
def spec():
    s = mh.macro(sex=1, muscle=.78, weight=.42, race=(.55, .45, 0), ideal=1)
    s.update({'torso/torso-vshape-incr': .35, 'torso/torso-muscle-pectoral-incr': .25, 'torso/torso-muscle-dorsi-incr': .3, 'neck/neck-scale-horiz-incr': .15,
              # 얼굴: 각진 턱, 높은 광대, 깊은 눈매
              'head/head-oval': .25, 'head/head-scale-horiz-decr': .15, 'head/head-fat-decr': .45, 'head/head-angle-in': .1, 'head/head-back-scale-depth-incr': .25,
              'chin/chin-bones-incr': .35, 'chin/chin-prominent-incr': .25, 'chin/chin-width-decr': .15, 'chin/chin-height-incr': .15,
              'nose/nose-scale-vert-incr': .1, 'nose/nose-width2-decr': .35, 'nose/nose-width1-decr': .2, 'nose/nose-point-width-decr': .3, 'nose/nose-hump-incr': .15, 'nose/nose-nostrils-width-decr': .25,
              'mouth/mouth-scale-horiz-incr': .1, 'mouth/mouth-lowerlip-volume-incr': .15, 'mouth/mouth-angles-down': .12,
              'eyebrows/eyebrows-angle-down': .35, 'eyebrows/eyebrows-trans-down': .3, 'eyebrows/eyebrows-trans-forward': .25, 'forehead/forehead-temple-decr': .1})
    s.update(lr('cheek/*-cheek-bones-incr', .4)); s.update(lr('cheek/*-cheek-inner-decr', .35)); s.update(lr('cheek/*-cheek-volume-decr', .3))
    s.update(lr('eyes/*-eye-corner2-up', .3)); s.update(lr('eyes/*-eye-height2-decr', .2)); s.update(lr('eyes/*-eye-scale-incr', .12))
    s.update(lr('hands/*-hand-scale-incr', .12))
    return s
