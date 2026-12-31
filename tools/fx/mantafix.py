"""bpy 5.3.1 휠에 든 Mantaflow 는 파이썬 쪽 부모 클래스 연결이 비어 있어 유체 계산이 시작하자마자 멈춘다
('LevelsetGrid' object has no attribute 'setConst', can't convert argument to GridBase*).
등록부에 적힌 부모 이름을 읽어 빈 연결을 이 프로세스 안에서만 이어 준다. 자리가 다르면 고치지 않고 멈춘다."""
import ctypes as C, os, sys


def lazy(cores=8):
    """함께 쓰는 컴퓨터: 실 8개, 낮은 우선순위. bpy 를 부르기 전에 써야 Mantaflow 의 실 수도 묶인다"""
    k = C.WinDLL('kernel32'); k.GetCurrentProcess.restype = C.c_void_p
    k.SetProcessAffinityMask.argtypes = [C.c_void_p, C.c_size_t]; k.SetPriorityClass.argtypes = [C.c_void_p, C.c_uint]
    h = k.GetCurrentProcess(); k.SetProcessAffinityMask(h, ((1 << cores) - 1) << 8); k.SetPriorityClass(h, 0x4000)


def fix():
    import bpy, manta
    u64 = lambda a: C.c_uint64.from_address(a).value

    def text(a):  # MSVC std::string: 15자까지는 안에, 넘으면 포인터
        n, cap = u64(a + 16), u64(a + 24); assert n < 200 and cap >= n, '문자열 자리가 다르다'
        return C.string_at(u64(a) if cap > 15 else a, n).decode()
    HEAD, BASE, NAME, MRO = 136, 760, 768, 344
    T = {}
    for x in dir(manta):
        t = getattr(manta, x)
        if isinstance(t, type) and u64(id(t) + MRO) == id(t.__mro__):
            try: n = text(id(t) - HEAD)
            except AssertionError: continue
            if n: T[n] = t
    assert {'LevelsetGrid', 'MACGrid', 'Grid<Real>', 'GridBase', 'PbClass'} <= set(T), f'등록부 모양이 다르다: {sorted(T)}'
    done = set()

    def go(n):
        if n in done: return
        done.add(n); t = T[n]; b = text(id(t) + NAME)
        if not b or b not in T: return
        go(b); assert u64(id(t) + BASE) in (0, id(T[b]) - HEAD), '부모 자리가 다르다'
        if len(t.__mro__) > 2: return
        C.c_uint64.from_address(id(t) + BASE).value = id(T[b]) - HEAD
        m = (t, *T[b].__mro__); C.pythonapi.Py_IncRef(C.py_object(m)); C.c_uint64.from_address(id(t) + MRO).value = id(m)
        C.pythonapi.PyType_Modified(C.py_object(t))
    for n in list(T): go(n)
    assert hasattr(manta.LevelsetGrid, 'setConst')
    return manta
