"""효과 그림의 유체 계산: 블렌더에 든 Mantaflow 로 연기와 불을 풀고 장마다 밀도와 열을 tools/fx/cache/<이름>/ 에 남긴다.
사용: tools/.venv/Scripts/python.exe -I tools/fx/sim.py boom|flame|smoke|ring|splash
한 번에 4분 반까지만 돌고 상태를 남긴다. 끝났으면 0, 이어서 다시 부르라면 3 으로 끝난다."""
import os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import mantafix
mantafix.lazy()
import ctypes as C
import numpy as np

NAME = sys.argv[1]; DIR = os.path.join(HERE, 'cache', NAME); os.makedirs(DIR, exist_ok=True)
F4 = np.float32


def noise(shape, cell, seed):
    """부드러운 잡음 -1..1. 배열 순서는 z, y, x"""
    g = np.random.default_rng(seed).uniform(-1, 1, [int(np.ceil(s / cell)) + 3 for s in shape]).astype(F4)
    for ax, s in enumerate(shape):
        p = np.arange(s) / cell; i = p.astype(int); f = (p - i).astype(F4); f = f * f * (3 - 2 * f)
        f = f.reshape([-1 if a == ax else 1 for a in range(3)])
        g = np.take(g, i, ax) * (1 - f) + np.take(g, i + 1, ax) * f
    return g


def fbm(shape, cell, seed, oct=3): return sum(noise(shape, cell / 2 ** i, seed + i) * .5 ** i for i in range(oct)) / 1.4


class Gas:
    """격자 (nx, ny, nz). 속도 단위는 한 걸음에 칸 수. d 그을음과 연기, t 열"""
    def __init__(s, n, floor):
        s.m = m = mantafix.fix(); m.setDebugLevel(0)
        s.n = n; s.shape = n[::-1]; s.S = m.Solver(name='gas', gridSize=m.vec3(*n), dim=3)
        s.fl = s.S.create(m.FlagGrid); s.fl.initDomain(boundaryWidth=1); s.fl.fillGrid()
        m.setOpenBound(s.fl, 1, 'xXyYZ' if floor else 'xXyYzZ', m.CellType_TypeOutflow | m.CellType_TypeEmpty)
        s.G = dict(v=s.S.create(m.MACGrid), d=s.S.create(m.RealGrid), t=s.S.create(m.RealGrid), p=s.S.create(m.RealGrid), c=s.S.create(m.RealGrid))

    def a(s, k):  # 이류 뒤에는 자리가 바뀌므로 볼 때마다 새로 연다
        q = np.ctypeslib.as_array(C.cast(int(s.G[k].getDataPointer(), 16), C.POINTER(C.c_float)), s.shape + ((3,) if k == 'v' else ()))
        return q

    def step(s, dt, rise=0., weight=0., vort=0., div=False, drag=0.):
        m, G, f = s.m, s.G, s.fl; s.S.timestep = dt
        for k in ('d', 't'): m.advectSemiLagrange(flags=f, vel=G['v'], grid=G[k], order=2); m.resetOutflow(flags=f, real=G[k])
        m.advectSemiLagrange(flags=f, vel=G['v'], grid=G['v'], order=2)
        v = s.a('v'); v[..., 2] += dt * (rise * s.a('t') - weight * s.a('d'))
        if drag: v *= np.exp(-drag * dt)
        if vort: m.vorticityConfinement(vel=G['v'], flags=f, strength=vort * dt)
        m.setWallBcs(flags=f, vel=G['v'])
        o = dict(perCellCorr=G['c']) if div else {}
        m.solvePressure(flags=f, vel=G['v'], pressure=G['p'], cgAccuracy=1e-2, preconditioner=3, **o)
        m.setWallBcs(flags=f, vel=G['v'])
        for k in ('d', 't'): np.clip(s.a(k), 0, 4, out=s.a(k))


def bye(code):  # bpy 정리 중에 멈추거나 엉뚱한 번호로 끝나는 일을 피한다
    sys.stdout.flush(); k = C.WinDLL('kernel32'); k.GetCurrentProcess.restype = C.c_void_p; k.TerminateProcess.argtypes = [C.c_void_p, C.c_uint]; k.TerminateProcess(k.GetCurrentProcess(), code)


def put(i, d, t=None):
    q = lambda a: (np.clip(a, 0, 1) * 255).astype(np.uint8)
    np.save(f'{DIR}/{i:03d}.npy', np.stack([q(d)] + ([q(t)] if t is not None else [])))


def run(g, frames, time_of, tick, sub=1.):
    """frames 장을 time_of(i) 시각에 남긴다. tick(시각, 간격) 이 한 걸음을 푼다"""
    t0 = time.time(); st = f'{DIR}/state.npz'; i = 0; now = 0.
    if os.path.exists(st):
        z = np.load(st); i, now = int(z['i']), float(z['now'])
        for k in 'vdt': g.a(k)[:] = z[k]
    while i < frames:
        end = time_of(i)
        while now < end - 1e-6:
            dt = min(sub, end - now); dt = dt if end - now <= sub else (end - now) / np.ceil((end - now) / sub); tick(now, dt); now += dt
        put(i, g.a('d'), g.a('t')); i += 1
        print(f'{NAME} {i}/{frames} 시각 {now:.1f} 최고 속도 {np.abs(g.a("v")).max():.1f} {time.time() - t0:.0f}초', flush=True)
        if time.time() - t0 > 265 and i < frames:
            np.savez(st, i=i, now=now, **{k: g.a(k) for k in 'vdt'}); bye(3)
    if os.path.exists(st): os.remove(st)
    open(f'{DIR}/done', 'w').close(); bye(0)


def boom():
    """폭발: 어긋나게 터지는 불덩이 열두 개가 부풀고, 식으며 검은 연기로 말려 오른다"""
    n = (144, 144, 176); g = Gas(n, False); R = np.random.default_rng(5); z, y, x = [q.astype(F4) for q in np.ogrid[:n[2], :n[1], :n[0]]]
    P = [(72, 72, 52, 9, 0, 4.)]
    for i in range(17):
        a, e = i * 2.4 + R.uniform(-.4, .4), R.uniform(-.3, 1.); r = R.uniform(10, 23)
        P.append((72 + r * np.cos(a) * np.cos(e), 72 + r * np.sin(a) * np.cos(e), 52 + r * np.sin(e) * 1.1, R.uniform(3.5, 8), R.uniform(.3, 8), R.uniform(2.5, 5)))
    N = fbm(g.shape, 11, 3); N2 = fbm(g.shape, 5, 9, 2); soot = np.clip(.72 + .7 * fbm(g.shape, 7, 17), .35, 1); hot = np.clip(.86 + .35 * fbm(g.shape, 9, 27), .5, 1)
    K = [fbm(g.shape, 11, 40 + 7 * i, 2) for i in range(3)]

    def tick(now, dt):
        c = g.a('c'); c[:] = 0; d, t = g.a('d'), g.a('t')
        for px, py, pz, r, s0, L in P:
            if s0 <= now < s0 + L:
                q = np.sqrt((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2) + N * r * .7 + N2 * r * .4; m = np.clip((r - q) / 2.5, 0, 1)
                np.maximum(d, m * soot, out=d); np.maximum(t, m * hot, out=t); c += m * 1.5 * (1 - (now - s0) / L * .6)
        if now < 14:
            for i in range(3): g.a('v')[..., i] += dt * K[i] * t * 1.2
        g.step(dt, rise=.12, vort=.6 if now < 30 else .32, div=True, drag=.016)
        t = g.a('t'); d = g.a('d'); t -= dt * (.006 + .045 * t ** 3 + .012 * (1 - np.clip(d * 1.4, 0, 1))); np.maximum(t, 0, out=t)
        v = g.a('v'); v[..., 2] += dt * .010 * d * (now > 25)
        if now > 60: d *= np.exp(-dt * .008)
    run(g, 64, lambda i: 1.2 + 112 * (.34 * i / 63 + .66 * (i / 63) ** 2), tick, 1.6)


def flame():
    """이어지는 불길. 뒤쪽 14장은 sheet.py 가 앞과 섞어 끝과 처음을 잇는다"""
    n = (104, 80, 192); g = Gas(n, True); z, y, x = [q.astype(F4) for q in np.ogrid[:n[2], :n[1], :n[0]]]
    H = [fbm((400, n[1], n[0]), c, s, 2) for c, s in ((9, 1), (17, 4))]; r = np.sqrt(((x[0] - 52) * .72) ** 2 + (y[0] - 40) ** 2)
    V = [fbm(g.shape, c, 60 + 5 * i, 2) for i, c in enumerate((17, 17, 17))]

    def tick(now, dt):
        i = int(now * 1.3) % 400; h = H[0][i] * .8 + H[1][i] * .8
        v = g.a('v')
        for k in range(2, 12):  # 둥근 더미에서 여러 갈래로 새어 나오는 불
            m = np.clip((10 + h * 13 - r - (k - 2) * .8) / 6, 0, 1); d, t = g.a('d')[k], g.a('t')[k]
            np.maximum(d, m, out=d); np.maximum(t, m, out=t); v[k, ..., 2] = np.maximum(v[k, ..., 2], m * 2.4)
        for k in range(3): v[..., k] += dt * (.12, .12, .08)[k] * np.roll(V[k], int(now * 2.2) % n[2], 0) * (g.a('t') > .03)
        g.step(dt, rise=.15, vort=.14, drag=.01)
        t = g.a('t'); t -= dt * (.0085 + .008 * t + .00004 * z); np.maximum(t, 0, out=t)
        d = g.a('d'); d *= np.exp(-dt * .04)
    run(g, 78, lambda i: 70 + i * 1.45, tick, 1.5)


def smoke():
    """피어오르는 연기 한 덩이. 떠오르는 만큼은 sheet.py 가 가운데로 당긴다"""
    n = (144, 144, 176); g = Gas(n, False); R = np.random.default_rng(11); z, y, x = [q.astype(F4) for q in np.ogrid[:n[2], :n[1], :n[0]]]
    N = fbm(g.shape, 10, 21, 4); K = [fbm(g.shape, 14, 70 + 7 * i, 3) for i in range(3)]; q = np.full(g.shape, 9., F4); w = np.zeros(g.shape, F4)
    for i in range(12):  # 크기와 솟는 힘이 다른 덩이들이 서로 감아 돌며 뭉게뭉게 부푼다
        a, e, r = i * 2.4, R.uniform(-.8, 1.), R.uniform(3, 17); b = (np.sqrt((x - 72 - r * np.cos(a)) ** 2 + (y - 72 - r * np.sin(a)) ** 2 + (z - 46 - r * np.sin(e)) ** 2) + N * 7) / R.uniform(6, 12)
        w = np.where(b < q, R.uniform(.5, 3.6), w).astype(F4); q = np.minimum(q, b)
    m = np.clip((1 - q) * 3, 0, 1); g.a('d')[:] = m * np.clip(.62 + .75 * fbm(g.shape, 6, 51), .1, 1); g.a('t')[:] = m
    for i in range(3): g.a('v')[..., i] = (K[i] * 2.6 + (w if i == 2 else 0)) * (q < 1.3)
    c = g.a('c')

    def tick(now, dt):
        c[:] = g.a('t') * .03 * np.exp(-now / 20)
        for i in range(3): g.a('v')[..., i] += dt * .10 * np.roll(K[(i + 1) % 3], int(now), 0) * g.a('t') * np.exp(-now / 50)
        g.step(dt, rise=.055, vort=.5 if now < 40 else .3, div=True, drag=.02); t = g.a('t'); t *= np.exp(-dt * .02); d = g.a('d'); d *= np.exp(-dt * (.004 + .0001 * now))
    run(g, 64, lambda i: 1 + 100 * (.5 * i / 63 + .5 * (i / 63) ** 2), tick, 1.7)


def ring():
    """착지 먼지: 바닥을 훑고 퍼지며 끝이 말려 오르는 고리"""
    n = (208, 208, 64); g = Gas(n, True); z, y, x = [q.astype(F4) for q in np.ogrid[:n[2], :n[1], :n[0]]]
    r = np.sqrt((x - 104) ** 2 + (y - 104) ** 2) + 1e-3; N = fbm(g.shape, 13, 31); K = [fbm(g.shape, 10, 80 + 7 * i, 2) for i in range(3)]
    lob = 1 + .55 * fbm((3,) + g.shape[1:], 26, 90, 2)[:1]  # 방향마다 나가는 힘이 다르다

    def tick(now, dt):
        d, v = g.a('d'), g.a('v')
        if now < 7:
            m = np.clip(1 - np.abs(r - 14 - now * 1.5) / 9 + N * .8, 0, 1) * np.clip((7 - z + N * 4) / 3, 0, 1)
            np.maximum(d, m, out=d); f = 5.2 * lob * (1 - now / 11)
            v[..., 0] += (f * (x - 104) / r - v[..., 0]) * m * .7; v[..., 1] += (f * (y - 104) / r - v[..., 1]) * m * .7; v[..., 2] += m * (.5 + N * .9) * .5
        for i in range(3): v[..., i] += dt * .07 * K[i] * d
        g.step(dt, weight=.0015, vort=.5, drag=.022); d = g.a('d'); d *= np.exp(-dt * (.004 + .0001 * now))
    run(g, 48, lambda i: 1 + 96 * (.42 * i / 47 + .58 * (i / 47) ** 2), tick)


def splash():
    """물보라: 왕관처럼 튀는 물줄기 천여 가닥과 가운데 물기둥. 가닥 안의 알갱이는 방향이 같고 빠르기만 달라 길게 늘어지다 방울로 끊긴다.
    알갱이의 포물선을 격자에 찍는다(유체 계산이 아니라 입자 계산)"""
    n = (176, 104, 176); R = np.random.default_rng(3); L, m = 1150, 260; M = L * m; w = (n[2], n[1], n[0]); G = .118
    a = R.uniform(0, 2 * np.pi, L); k = R.random(L) < .17  # k: 가운데 기둥
    lob = sum(np.cos(a * f + p) * s for f, p, s in ((5, .4, .34), (8, 2.1, .30), (13, 4., .2)))
    e = np.where(k, R.normal(1.5, .055, L), 1.12 + .13 * lob + R.normal(0, .085, L)); s0 = np.where(k, R.uniform(2.2, 5.3, L), 3.5 + 1.25 * lob + R.normal(0, .5, L))
    born = np.where(k, R.uniform(3, 9, L), R.uniform(0, 4, L)); r0 = np.where(k, R.uniform(0, 4, L), 9 + R.normal(0, 1.8, L)); fat = R.random(L) ** 2.5 * 1.8 + .25
    I = np.repeat(np.arange(L), m); u = np.tile(np.linspace(0, 1, m), L); knot = .5 + .5 * np.sin(u * R.uniform(14, 46, L)[I] + R.uniform(0, 6, L)[I])  # 가닥의 매듭이 방울이 된다
    s = s0[I] * (.42 + .58 * u ** .8) * (1 + .014 * R.normal(size=M)); a = a[I] + R.normal(0, .016, M); e = e[I] + R.normal(0, .013, M); born, r0 = born[I], r0[I]
    size = fat[I] * (.12 + knot ** 3 * 1.5) * R.uniform(.4, 1.6, M); dr = np.where(R.random(M) < .25, R.uniform(.03, .07, M), .006)
    for i in range(36):
        D = np.zeros(n[0] * n[1] * n[2], np.float64)
        for sub in range(4):
            t = np.maximum(0, 1.8 + i * 2.25 + sub * .28 - born); on = (t > 0); q = (1 - np.exp(-dr * t)) / dr
            h = r0 + s * np.cos(e) * q; Z = 3 + s * np.sin(e) * q - G * (t - q) / dr; X, Y = 88 + h * np.cos(a), 52 + h * np.sin(a) * .8
            ok = on & (Z > 2) & (Z < n[2] - 2) & (X > 1) & (X < n[0] - 2) & (Y > 1) & (Y < n[1] - 2)
            ix = [np.floor(v[ok]).astype(np.int64) for v in (X, Y, Z)]; fx = [v[ok] - j for v, j in zip((X, Y, Z), ix)]
            for c in range(8):
                o = [(c >> b) & 1 for b in range(3)]; W = size[ok]
                for b in range(3): W = W * (fx[b] if o[b] else 1 - fx[b])
                D += np.bincount((ix[0] + o[0]) + n[0] * ((ix[1] + o[1]) + n[1] * (ix[2] + o[2])), W, D.size)
        put(i, (D.reshape(w) * .10).astype(F4)); print('splash', i, flush=True)
    open(f'{DIR}/done', 'w').close()


globals()[NAME]()
