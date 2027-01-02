"""효과음 묶음 만들기: raw/ 에 받아 둔 CC0 녹음 → 자르고 겹치고 크기를 맞춰 assets/sound.bin 하나로.

실행: tools/.venv/Scripts/python -I tools/sound/pack.py [출력 파일]   (bpy 에 든 aud 로 읽고 쓴다. 출력 파일을 주지 않으면 assets/sound.bin)
sound.bin = 머리 길이(4바이트) + 머리(JSON: 이름 → [크기 db, 높낮이 흔들림(2 = 이어지는 소리), [시작, 길이] ...]) + ogg 여러 개
소리 하나 = 겹 여러 개. 겹 = (파일, 세기, 늦게 시작, 자를 시작, 자를 길이, 빠르기, 1 거꾸로 2 서서히 커짐)
"""
import sys, os, glob, json, struct, tempfile
import bpy, aud, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); RAW = HERE + '/raw'; OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', 'assets', 'sound.bin'); SR = 44100
FILES = {}
for f in glob.glob(RAW + '/ai/f/*') + glob.glob(RAW + '/sse/f/*') + glob.glob(RAW + '/cc0/repo/*/**/*.*', recursive=True):
    p = f.replace('\\', '/').split('/'); k = os.path.splitext(p[-1])[0]
    if 'Preview' not in k: FILES[('c:' + p[p.index('repo') + 1].replace('kenney_impactsounds', 'kn') + '/' if 'repo' in p else 's:' if 'sse' in p else '') + k] = f
USED = {}
def load(name):
    k = [x for x in FILES if x == name] or [x for x in FILES if name.startswith(('c:', 's:')) and x.startswith(name)]
    assert len(k) == 1, (name, k[:5]); f = FILES[k[0]]; USED[f] = 1
    s = aud.Sound.file(f); a = np.asarray(s.data(), np.float64); r = float(s.specs[0])
    return (a.mean(1) if a.ndim > 1 else a), r
def rs(m, k):  # 빠르기와 표본율을 함께 바꾼다
    if abs(k - 1) < 1e-6: return m
    n = int(len(m) / k)
    if k > 1:  # 접히는 높은 소리를 먼저 깎는다
        F = np.fft.rfft(m); F[int(len(F) / k):] = 0; m = np.fft.irfft(F, len(m))
    return np.interp(np.arange(n) * k, np.arange(len(m)), m)
def hp(m, f):
    F = np.fft.rfft(m); q = np.fft.rfftfreq(len(m), 1 / SR); return np.fft.irfft(F * (1 / (1 + (f / np.maximum(q, 1e-3)) ** 4)), len(m))
def env(m, h=220): k = max(1, len(m) // h); return np.sqrt((m[:k * h].reshape(k, -1) ** 2).mean(1) + 1e-14) if len(m) >= h else np.array([1e-7])
def layer(L):
    L = (L,) if isinstance(L, str) else L; f, g, at, a, n, k, rev = (*L, *(1, 0, None, None, 1, 0)[len(L) - 1:])
    m, r = load(f)
    if a is not None or n: a = a or 0; m = m[int(a * r):int((a + n) * r) if n else None]
    m = hp(rs(m, r / SR * k), 28); e = env(m); on = int(np.argmax(e > e.max() * .06)) * 220
    if a is None: m = m[max(0, on - 60):]  # 앞의 침묵을 없애 누르자마자 난다
    if rev == 1: m = m[::-1]
    e = env(m); end = (len(e) - int(np.argmax(e[::-1] > e.max() * .012))) * 220; m = m[:end + 400]
    f1 = min(len(m) // 3, int(.012 * SR) if not n else int((.45 * n if n > 3 else .12 * min(1, n)) * SR)); m = m.copy(); m[-f1:] *= np.linspace(1, 0, f1) ** 1.5; q = min(40, len(m)); m[:q] *= np.linspace(0, 1, q)
    if a: q = len(m) // 5 if rev == 2 else min(len(m) // 4, 300); m[:q] *= np.linspace(0, 1, q)
    return m / max(1e-9, env(m, 882).max()) * g, int(at * SR)
def one(layers, db):
    P = [layer(L) for L in (layers if isinstance(layers, list) else [layers])]; m = np.zeros(max(o + len(x) for x, o in P))
    for x, o in P: m[o:o + len(x)] += x
    m *= 10 ** (db / 20) * .5 / max(1e-9, env(m, 2205).max()); pk = np.abs(m).max(); lim = .89
    return np.where(np.abs(m) > .6, np.sign(m) * (.6 + (lim - .6) * np.tanh((np.abs(m) - .6) / (lim - .6))), m)  # 튀는 곳만 부드럽게 누른다
def loop(f, a, n, db, x=1.5, k=1):  # 이어 붙인 자리가 들리지 않게 끝을 처음과 겹친다
    m, r = load(f); m = hp(rs(m[int(a * r):int((a + n + x) * r)], r / SR * k), 28); X = int(x / k * SR); t = np.linspace(0, 1, X); o = m[:-X].copy(); o[:X] = o[:X] * np.sin(t * np.pi / 2) + m[-X:] * np.cos(t * np.pi / 2)
    o *= 10 ** (db / 20) * .12 / np.sqrt((o ** 2).mean()); return np.clip(o, -.95, .95)
def V(p, *n, **k): return [p % i for i in n]
I = 'c:kn/impact'
S = {  # 이름: (크기 db, [변주...]).  겹은 목록, 변주는 바깥 목록
 # ── 몸 ──
 'step': (-15, [[f'step_boot-0{i}', (f'step-0{1 + i % 4}', .5)] for i in range(1, 6)]),
 'stepwet': (-15, [[f'step_boot-0{i}', (f'foley_step_wet-0{i}', .7)] for i in (1, 2, 3)]),
 'heavy': (-10, [[f'{I}Soft_heavy_00{i}', (f'foley_step_armor-0{1 + i}', .4, .01)] for i in range(4)]),
 'jump': (-14, [[f'cloth-0{i}', (f'swing-0{i}', .7)] for i in (2, 4)]),
 'leap': (-6, [[('swing-01', 1, 0, None, None, .7), ('foley_cloth_sweep-03', .7), ('s:FIREWhsh', .5, 0, .1, .9)]]),
 'land': (-10, [[f'{I}Soft_heavy_00{i}', (f'step_boot-0{1 + i}', .5)] for i in (0, 1, 3)]),
 'landhard': (-4, [[f'{I}Mining_00{i}', (f'foley_rubble-0{1 + i}', .35, .03), (f'{I}Punch_heavy_00{i}', .5)] for i in range(3)]),
 'slam': (0, [[f'boom-0{i}', (f'c:sci-fi-sounds/lowFrequency_explosion_000', .7), (f'rubble-0{i}', .4, .08)] for i in (1, 2)]),
 'whoosh': (-14, [[(f'swing-0{i}', 1, 0, None, None, .85), (f'foley_swish_wide-0{i}', .5, .03)] for i in (1, 2, 3, 4)]),
 'flip': (-13, [[('cloth-04', 1), ('swing-03', .8, .04)], [('cloth-02', 1), ('swing-04', .8, .06)], [('cloth-03', 1), ('swing-02', .8, .05)]]),
 'splash': (-3, [[('s:EXPLReal_Depth', .5, .05, 6.2, 2.2), 'foley_water_land-04', ('foley_splash-01', .7)]]),
 'scrape': (-13, V('foley_scrape-0%d', 1, 2) + ['foley_scrape_ring-03']),
 'heart': (-9, [[(f'{I}Soft_heavy_001', 1, 0, None, None, .75), (f'{I}Soft_heavy_002', .7, .19, None, None, .8)]]),
 # ── 줄: 던지기, 걸림, 회수 ── 애셔 사슬, 카르돈 케이블, 제피라 비단, 카젠 전격, 셀레인 별빛
 'throw0': (-9, [[f'chain-0{i}', (f'swing-0{i}', .7), (f'motion_fine_chain-0{i}', .4, 0, None, .7)] for i in (1, 2, 3)]),
 'hook0': (-9, [[f'foley_ring-0{i}', (f'metal_heavy-0{i}', .8), (f'chain-0{i}', .5, .02), ('fire-02', .3, 0, None, .5)] for i in (1, 2, 3)]),
 'reel0': (-14, [[f'motion_fine_chain-0{i}', (f'foley_scrape_ring-0{i}', .5)] for i in (1, 2, 3)]),
 'throw1': (-6, [[f'arcana_piston-0{i}', (f'metal_heavy-0{i}', .8), (f'arcana_puff-0{i}', .6, .04)] for i in (3, 4)]),
 'hook1': (-7, [[f'{I}Plate_heavy_00{i}', (f'foley_ring-0{1 + i}', .4)] for i in (0, 1, 2)]),
 'reel1': (-15, V('motion_ratchet-0%d', 1, 2)),
 'throw2': (-10, [[f'foley_swish_wide-0{i}', (f'blade-0{i}', .3), (f'cloth-0{i}', .8)] for i in (1, 2, 3)]),
 'hook2': (-11, [[f'foley_hard_snap-0{i}', (f'cloth-0{i}', .8)] for i in (1, 2, 4)]),
 'reel2': (-15, V('cloth-0%d', 1, 3, 4)),
 'throw3': (-9, V('arcana_discharge-0%d', 1, 2, 3)),
 'hook3': (-9, [['arcana_short-02', (f'{I}Metal_medium_000', .5)], [('arcana_short-01', 1), (f'{I}Metal_medium_003', .5)]]),
 'reel3': (-15, V('arcana_ricochet-0%d', 1, 2, 4)),
 'throw4': (-12, [[f'{I}Bell_heavy_00{i}', (f'foley_swish_wide-0{1 + i}', .8)] for i in (0, 1)]),
 'hook4': (-12, [[f'{I}Glass_light_00{i}', (f'{I}Bell_heavy_00{i}', .5)] for i in (0, 1, 3)]),
 'reel4': (-17, V('arcana_crystal-0%d', 1, 2)),
 'snapoff': (-9, [['foley_hard_snap-03', ('chain-02', .8)]]),
 'grab': (-7, [[f'chain-0{i}', (f'punch-0{i}', .8), (f'foley_smack-0{i}', .4)] for i in (1, 2, 3)]),
 'spin': (-10, [[('swing-01', 1, 0, None, None, .7), ('swing-03', .9, .32, None, None, .7), ('motion_fine_chain-02', .5)]]),
 # ── 주먹 ──
 'swing': (-14, V('swing-0%d', 1, 2, 3, 4)),
 'punch': (-6, [[f'punch-0{i}', (f'{I}Punch_medium_00{i}', .7)] for i in (1, 2, 3, 4)]),
 'punchhard': (-2, [[f'punch_heavy-0{i}', (f'foley_smack-0{1 + i % 3}', .4), (f'{I}Punch_heavy_00{i}', .7)] for i in (1, 2, 3, 4)]),
 'acc0': (-14, [[(f'fire-0{i}', 1, 0, None, .6), (f'chain-0{i}', .6)] for i in (1, 2, 3)]),
 'acc1': (-13, V('hull-0%d', 1, 4) + ['plate-01', 'plate-03']),
 'acc2': (-15, V('blade-0%d', 1, 2, 3)),
 'acc3': (-14, V('arcana_ricochet-0%d', 1, 2, 3)),
 'acc4': (-16, [f'{I}Glass_medium_00{i}' for i in (0, 1, 3)]),
 'hurt': (-5, [[f'{I}Punch_medium_00{i}', (f'foley_deep_hit-0{1 + i}', .8), (f'cloth-0{1 + i}', .3)] for i in range(3)]),
 'body': (-9, [[f'foley_thump-0{i}', (f'cloth-0{i}', .3)] for i in (1, 2, 3)]),
 'finish': (-2, [['punch_heavy-01', ('rupture-01', .8, .01), ('c:sci-fi-sounds/lowFrequency_explosion_000', .7, .02, None, None, .8)], ['punch_heavy-03', ('rupture-03', .7, .01), ('c:sci-fi-sounds/lowFrequency_explosion_000', .7, .02, None, None, .7)]]),  # 마지막 일격: 깊은 타격에 낮은 울림이 길게 남는다(느린 화면)
 'faint': (-4, [['foley_heavy_drop-01', ('c:sci-fi-sounds/lowFrequency_explosion_001', .6), ('foley_thump-01', .8, .3)]]),
 # ── 기술 ──
 'cast': (-10, [[('boom-01', .8, 0, .02, .7, 1, 1), ('foley_cloth_sweep-03', .5)]]),
 'fire': (-5, [[f'fire-0{i}', ('s:FIREWhsh', .6, 0, .1, 1.2)] for i in (3, 4, 5)]),
 'shell': (-3, [[f'c:sci-fi-sounds/explosionCrunch_00{i}', (f'c:25-CC0-bang-sfx/cannon_0{j}', .6)] for i, j in ((0, 1), (3, 2))]),
 'gust': (-7, ['arcana_torrent-03', [('arcana_torrent-01', 1, 0, .2, 1.8)]]),
 'zap': (-7, ['arcana_short-01', 'arcana_short-02', [('s:ELECArc', 1, 0, 11.6, 1.1)]]),
 'star': (-9, [['arcana_implosion-02', ('arcana_crystal-03', .4)], ['arcana_unbind-01', (f'{I}Bell_heavy_001', .3)]]),
 'boom': (-1, [['s:EXPLReal_Single_heavy_explosions_2', ('boom-02', .7)], ['s:EXPLReal_Heavy_sharp', ('boom-03', .7)], ['s:EXPLReal_Explosion_with', ('boom-01', .7)]]),
 'bigboom': (2, [[('s:EXPLReal_Large_explosion', 1, 0, .6, 4.8), ('c:sci-fi-sounds/lowFrequency_explosion_000', .8), ('boom-01', .6)]]),
 'collapse': (0, [[('s:DESTRClpse_Wall', 1, 0, 3, 6), ('c:sci-fi-sounds/lowFrequency_explosion_000', .7)]]),
 # ── 카르돈 비행과 화기 ──
 'gun': (-8, [[(f'shot-0{i}', 1, 0, None, .22, 1.1), (f'c:25-CC0-bang-sfx/shot_0{1 + i % 3}', .35, 0, None, .16)] for i in (1, 2, 3, 4)]),
 'gunfar': (-12, [(f'shot-0{i}', 1, 0, None, .3, .8) for i in (1, 2, 3)]),
 'missile': (-6, [[('c:50-cc0-sci-fi-sfx/rocket', 1, 0, .35, 1.1, 1.2), ('s:AERORckt_Small', .6, 0, .7, .8)], [('c:50-cc0-sci-fi-sfx/rocket', 1, 0, .4, 1, 1.4), 'arcana_jet-01']]),
 'cannon': (-1, [[('s:GUNCano_6_inch', 1, 0, .45, 3), ('boom-02', .6)]]),
 'ignite': (-6, [[('s:FIREWhsh', 1, 0, .15, 1.4), ('arcana_jet-02', .5)]]),
 # ── 물건과 도시 ──
 'glass': (-6, [f'foley_glass_break-0{i}' for i in (1, 2, 3)] + ['foley_shards-02']),
 'clank': (-10, ['motion_clank-02', 'motion_clank-03', f'{I}Metal_medium_000', f'{I}Metal_medium_003']),
 'thud': (-11, [f'{I}Wood_medium_000', f'{I}Plank_medium_001', f'{I}Generic_light_002']),
 'wreck': (-5, [['foley_sheet_hit-02', (f'{I}Plate_heavy_004', .8), ('foley_dent-01', .6)], ['foley_topple-02', ('foley_sheet_hit-03', .7), (f'{I}Plate_heavy_002', .8)]]),
 'crash': (-1, [[('s:DESTRCrsh_Big_heavy', 1, 0, 1.55, .9), (f'{I}Plate_heavy_004', .7), ('foley_glass_break-03', .3)]]),
 'rubble': (-9, V('rubble-0%d', 1, 2, 3)),
 'horn': (-9, ['motion_car_horn_out-02']),
 'toot': (-9, ['motion_car_horn_out-01']),  # 두 번째 경적: 차마다 'horn' 과 'toot' 가운데 제 소리를 가진다(cars.js)
 'spray': (-15, [[(f'c:40-cc0-water-splash-slime-sfx/splash_0{i}', 1, 0, a, n, 1, 2)] for i, a, n in ((7, .03, 1.05), (5, .03, .95), (1, .08, .9))]),  # 젖은 길을 지나는 바퀴: 첫 타격을 잘라 내고 서서히 커지게 한다
 'roof': (-8, [['foley_metal_land-01', ('foley_dent-03', .6)], ['foley_metal_land-03', ('foley_dent-01', .6)], ['foley_metal_land-04', ('foley_sheet_flex-02', .5)]]),  # 차 지붕에 내려선다
 'thunder': (0, [('s:THUN_Thunder_claps', 1, 0, 2.4, 8), ('s:THUN_Rolling', 1, 0, 12.6, 8), ('s:THUN_Thunderclap_strong', 1, 0, 2.1, 7.5)]),
 'siren': (-6, [('s:ALRMSirn_Distant', 1, 0, 30, 14, 1, 2)]),
 'foghorn': (-3, [('s:HORNAir_Fog_horn', 1, 0, 0, 8)]),
 'twohorn': (-1, [[('s:HORNAir_Two', 1, 0, .3, 2.5), (('s:HORNAir_Two'), .5, .5, .3, 2.4, .5)]]),
 'buoy': (-8, [('s:BELLMisc_BOUY', 1, 0, 82, 7)]),
 'train': (-8, [('s:METLMvmt_GIRDERS', 1, 0, 48.5, 5, 1, 2)]),
 'heli': (-7, [('s:AEROHeli', 1, 0, 9, 16, 1, 2)]),
 # ── 불타는 천막, 문과 사슬, 물가와 배, 전기 ── 이야기 장면과 물가에 쓴다
 'crackle': (-13, [['c:100-CC0-wood-metal-SFX/wood_cracking_01', ('foley_crack-02', .6, .09)], ['c:100-CC0-wood-metal-SFX/wood_cracking_03', ('c:75-cc0-breaking-falling-hit-sfx/bfh1_wood_breaking_02', .7, .13)], ['c:100-CC0-wood-metal-SFX/wood_cracking_04'], ['foley_crack-01', ('c:100-CC0-wood-metal-SFX/wood_cracking_02', .8, .07), ('foley_crack-03', .5, .21)], ['c:75-cc0-breaking-falling-hit-sfx/bfh1_wood_breaking_03'], ['foley_break-03', ('foley_crack-02', .5, .05)]]),
 'chain': (-7, [[('s:CHAINMvmt_Hitting', 1, 0, 20, 2), ('motion_fine_chain-01', .45), ('chain-03', .6, .04)], [('s:CHAINMvmt_Hitting', 1, 0, 13.25, 2), ('motion_fine_chain-02', .45, .1), ('chain-01', .6)], [('s:CHAINMvmt_Hitting', 1, 0, 20.9, 1.2, .85), ('motion_fine_chain-03', .45, .05), ('chain-02', .6, .08)]]),  # 굵은 쇠사슬을 끌어 감는다: 옛 녹음의 몸통에 깨끗한 쇳소리를 얹는다
 'door': (-4, [['c:100-CC0-SFX/slam_03', ('motion_door_slam-02', .7), ('c:100-CC0-wood-metal-SFX/metal_slam_01', .6, .01)], ['c:100-CC0-SFX/slam_02', ('motion_door_slam-03', .8), ('metal_heavy-02', .4, .02)]]),
 'lock': (-10, [['c:100-CC0-wood-metal-SFX/lock_open_01', (f'{I}Metal_heavy_002', .5, .47)], ['c:80-CC0-RPG-SFX/lock_03', ('c:80-CC0-RPG-SFX/lock_02', .9, .22), (f'{I}Metal_heavy_004', .5, .24)]]),  # 걸쇠가 돌고 철컥 잠긴다
 'creak': (-12, [[('creak-02', 1, 0, None, None, .7)], [('creak-01', 1, 0, None, None, .6), ('creak-03', .6, .4, None, None, .7)], [('creak-03', 1, 0, None, None, .55), ('creak-01', .7, .32, None, None, .75)], [('creak-02', 1, 0, None, None, .5)]]),  # 선체와 부두의 나무: 느리게 돌려 크고 무겁게
 'lap': (-14, [[('c:40-cc0-water-splash-slime-sfx/splash_02', 1, 0, None, None, .8), ('water-02', .6, .3)], [('foley_water_land-01', 1, 0, None, None, .75), ('water-03', .5, .3)], [('c:40-cc0-water-splash-slime-sfx/splash_09', 1), ('foley_water_land-05', .7, .12, None, None, .8)]]),  # 둑과 뱃전을 치는 물
 'arc': (-3, [[('s:ELECSprk_Loud', 1, 0, 10, 2.4), ('s:ELECArc', .7, 0, 7, 2.2), ('s:ELECSprk_Huge', .6, 0, .1, 1.6), ('arcana_discharge-01', .5)]]),  # 전류가 흐른다: 웅웅거리는 바탕에 튀는 불꽃
 'breaker': (-6, [['c:100-CC0-SFX/switch_02', (f'{I}Metal_heavy_001', .7, .015), ('hull-03', .6, .02)], ['c:100-CC0-SFX/switch_01', (f'{I}Metal_heavy_003', .7, .02), ('hull-01', .6, .02)]]),  # 큰 차단기를 내린다
 'paper': (-15, ['c:80-CC0-RPG-SFX/book_01', 'c:80-CC0-RPG-SFX/book_02', 'c:80-CC0-RPG-SFX/book_04']),  # 문서를 넘긴다
 # ── 군중 ── 옛 영화 녹음(SSE CROWDS)이라 잡음이 있다. 멀리서 나거나 바탕에 깔리는 소리로만, 작게 쓴다. 길이를 3초 넘게 잘라 끝이 길게 잦아들게 한다
 'cheer': (-11, [[('s:CRWDCheer_Outdoor', 1, 0, 14.3, 3.9)], [('s:CRWDCheer_Outdoor', 1, 0, 23.85, 3.7)], [('s:CRWDCheer_Outdoor', 1, 0, 42.0, 4.0)], [('s:CRWDReac_Large_group', 1, 0, 19.75, 3.6, 1, 2)]]),  # 시민 몇이 보내는 환호
 'ovation': (-11, [[('s:CRWDReac_Large_group', 1, 0, 30.25, 7, 1, 2)]]),  # 여럿이 길게 치는 박수와 환호(객석, 큰 무리)
 'ooh': (-13, [[('s:CRWDReac_Crowd_reactions', 1, 0, 13.85, 3.5)], [('s:CRWDReac_Crowd_reactions', 1, 0, 51.2, 3.6, 1, 2)], [('s:CRWDReac_Crowd_reactions', 1, 0, 35.0, 3.4)]]),  # 감탄
 'giggle': (-15, [[('s:CRWDChld_Children', 1, 0, .1, 3.3, 1, 2)], [('s:CRWDChld_Children', 1, 0, 3.5, 3.3, 1, 2)]]),  # 아이들 웃음
 'gasp': (-11, [[('s:CRWDReac_Horrified', 1, 0, 1.2, 3.5)], [('s:CRWDReac_Horrified', 1, 0, 6.75, 3.3, 1, 2)]]),  # 놀라 숨을 삼키는 무리
 'scream': (-10, [[('s:CRWDPanic_Medium', 1, 0, 1.65, 3.4)], [('s:CRWDPanic_Medium', 1, 0, 7.5, 3.3, 1, 2)], [('s:CRWDPanic_Medium', 1, 0, 11.25, 3.2, 1, 2)]]),  # 달아나는 무리의 비명
 # ── 레이드 ──
 'warn': (-6, [[('boom-03', 1, 0, .02, 1.1, 1.1, 1)], [('c:sci-fi-sounds/lowFrequency_explosion_001', 1, 0, .05, .9, 1, 1)]]),
 'stomp': (-3, [[f'{I}Mining_00{i}', ('c:sci-fi-sounds/lowFrequency_explosion_001', .7)] for i in (0, 1, 3)]),
 'roar': (0, [[('roar-02', 1, 0, None, None, .62), ('roar-01', .8, .05, None, None, .55), ('c:80-CC0-creature-sfx-2/roar_05', .7, 0, None, None, .7)]]),
 # ── 알림과 단추 ──
 'hover': (-26, [f'{I}Generic_light_001', f'{I}Generic_light_003']),
 'click': (-14, [['metal_tap-01', (f'{I}Metal_heavy_002', .5)], ['metal_tap-02', (f'{I}Metal_heavy_004', .5)]]),
 'alert': (-9, [[(f'{I}Bell_heavy_001', 1, 0, None, None, .75), (f'{I}Bell_heavy_001', .7, .42, None, None, .75)]]),
 'quest': (-10, [[(f'{I}Bell_heavy_000', 1), ('prompt-02', .3)]]),
 'win': (-8, [[(f'{I}Bell_heavy_000', 1), (f'{I}Bell_heavy_000', .8, .13, None, None, 1.335), ('prompt-02', .2)]]),
 'level': (-6, [[(f'{I}Bell_heavy_000', 1), (f'{I}Bell_heavy_000', .8, .14, None, None, 1.26), (f'{I}Bell_heavy_000', .8, .28, None, None, 1.5), ('s:FIREWhsh', .4, 0, .1, 1.4)]]),
 'fail': (-7, [[('c:100-CC0-SFX/gong_02', 1, 0, None, None, .7), ('c:sci-fi-sounds/lowFrequency_explosion_001', .5)]]),
 'clear': (-3, [[('bell-01', 1, 0, None, None, .75), ('bell-01', .8, .5, None, None, 1), ('c:100-CC0-SFX/gong_02', .5, 0, None, None, .6)]]),
 'deny': (-14, [f'{I}Tin_medium_002', f'{I}Tin_medium_000']),
 'orb': (-13, [f'{I}Glass_light_001']),
 'xp': (-18, ['metal_tap-04']),

}
TONE = 'cheer ovation ooh giggle gasp scream throw4 hook4 horn toot siren foghorn twohorn buoy train heli hover click alert quest win level fail clear deny orb xp cannon thunder heart'.split()  # 음이 있거나 긴 것은 높낮이를 흔들지 않는다
LOOPS = {  # 이름: 파일, 시작, 길이, 크기 db
 'rain': ('nature_steady_downpour', 20, 14, 0), 'wind': ('nature_winter_wind', 24, 14, 0), 'city': ('city_sf_night', 20, 20, 0), 'traffic': ('city_balcony_traffic', 30, 16, 0), 'sea': ('nature_shore_foam', 6, 14, 0), 'vent': ('city_ventilation', 20, 10, 0), 'jet': ('c:sci-fi-sounds/thrusterFire_003', .3, 3.4, 0, .8), 'flame': ('s:FIREBurn_Fire_burning', 8, 7, 0),
 'fair': ('s:AMBAmus', 29, 10, 0), 'house': ('s:CRWDConv_Interior', 3, 10, 0), 'panic': ('s:CRWDPanic_Large', 51.5, 10, 0), 'hush': ('s:CRWDQuiet_Courtroom', 8, 5.5, 0), 'murmur': ('s:CRWDWalla_Crowd', 0, 9, 0), 'chatter': ('s:CRWDWalla-CAFE', 6, 7.5, 0),  # 군중의 바탕: 서커스 터, 객석, 갇힌 객석의 아우성, 실내의 술렁임, 구경꾼, 거리의 말소리
 'moor': ('s:BOATMisc_CREAKS', 1, 8, 0), 'blaze': ('s:FIREBrst_Flame_thrower', 40, 8, 0),  # moor: 매어 둔 배가 삐걱거린다(항만의 물가, 갑판 장면의 바탕). blaze: 타는 천막의 불길(flame 은 낮은 울림뿐이라 그 위에 깐다)
}
if __name__ == '__main__':
    T = tempfile.mkdtemp(); idx = {}; blob = b''; tot = 0
    def put(m, br):
        global blob, tot
        f = os.path.join(T, f'{len(blob)}.ogg'); aud.Sound.buffer(np.asarray(m, np.float32)[:, None].copy(order='C'), SR).write(f, SR, aud.CHANNELS_MONO, aud.FORMAT_S16, aud.CONTAINER_OGG, aud.CODEC_VORBIS, br)
        b = open(f, 'rb').read(); q = [len(blob), len(b)]; blob += b; tot += len(m) / SR; return q
    for k, (db, v) in S.items():
        o = []
        for x in v:
            m = one(x, 0); pk = np.abs(m).max(); assert .05 < pk <= .9 and np.isfinite(m).all(), (k, pk); assert np.argmax(np.abs(m) > .05 * pk) < .06 * SR or k in ('cast', 'warn', 'siren', 'heli', 'thunder', 'train', 'gust', 'buoy', 'foghorn', 'star', 'splash', 'roar', 'flip', 'throw4', 'reel4', 'twohorn', 'cheer', 'ovation', 'ooh', 'giggle', 'gasp', 'scream'), (k, x, np.argmax(np.abs(m) > .05 * pk) / SR); o.append(put(m, 96000 if len(m) < 3 * SR else 64000))
        idx[k] = [db, 0 if k in TONE else .06, *o]
    for k, a in LOOPS.items(): idx[k] = [0, 2, put(loop(*a[:4], x=a[4] if len(a) > 4 else 1.5), 72000)]
    h = json.dumps(idx, separators=(',', ':')).encode(); open(OUT, 'wb').write(struct.pack('<I', len(h)) + h + blob)
    print(f'이름 {len(idx)}개, 소리 {sum(len(v) - 2 for v in idx.values())}개, {tot:.0f}초, {(len(h) + len(blob)) / 1e6:.2f}MB, 쓴 녹음 {len(USED)}개')
    json.dump(sorted(os.path.relpath(f, RAW).replace('\\', '/') for f in USED), open(HERE + '/used.json', 'w', encoding='utf-8'), indent=0, ensure_ascii=False)
