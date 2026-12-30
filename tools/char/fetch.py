# MakeHuman(MPFB2) CC0 인체 데이터를 고정된 커밋에서 받는다. 이미 있으면 건너뛴다
import hashlib, json, os, re, sys, urllib.request, concurrent.futures as cf
SHA = '33c2ef9af4'
REPO = 'makehumancommunity/mpfb2'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'makehuman')
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch'}), timeout=60).read()
tree = json.loads(get(f'https://api.github.com/repos/{REPO}/git/trees/{SHA}?recursive=1'))
D = 'src/mpfb/data/'
def want(p):
    if p in ('LICENSE.ASSETS.md',): return True
    if not p.startswith(D): return False
    q = p[len(D):]
    if q in ('3dobjs/base.obj', 'mesh_metadata/basemesh_vertex_groups.json', 'mesh_metadata/hm08.mirror', 'mesh_metadata/hm08_config.json',
             'rigs/standard/rig.game_engine.json', 'rigs/standard/weights.game_engine.json', 'targets/target.json'): return True
    if q.startswith('targets/asym'): return False
    if not q.startswith('targets/') or not q.endswith('.target.gz'): return False
    if q.startswith('targets/macrodetails/'):
        if 'baby' in q or 'child' in q: return False
        if '/height/' in q: return False
        if '/proportions/' in q: return bool(re.search(r'-young-(average|max)muscle-averageweight', q))
        return True
    return not re.search(r'targets/(genitals|breast)/', q) or 'cup-averagefirmness' in q and 'young' in q
L = [t for t in tree['tree'] if t['type'] == 'blob' and want(t['path'])]
print(len(L), '개', round(sum(t['size'] for t in L) / 1e6, 1), 'MB', tree['sha'][:12])
if '--list' in sys.argv: sys.exit()
def one(t):
    p = t['path']; f = os.path.normpath(os.path.join(OUT, p.removeprefix(D)))
    assert f.startswith(OUT)
    if not os.path.exists(f):
        b = get(f'https://raw.githubusercontent.com/{REPO}/{SHA}/' + urllib.request.quote(p))
        assert hashlib.sha1(b'blob %d\0' % len(b) + b).hexdigest() == t['sha'], p   # git 해시로 원본 확인
        os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'wb').write(b)
    return t['size']
with cf.ThreadPoolExecutor(12) as ex: print('받음', round(sum(ex.map(one, L)) / 1e6, 1), 'MB, 원본 해시 일치')
