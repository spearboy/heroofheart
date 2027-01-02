# people.glb 두 개를 견준다: 무리가 쓰는 메시(n_, m_, f_)와 그림 두 장이 글자 하나 다르지 않은지. python -I tools/char/glbsame.py old.glb new.glb
import sys, json, struct, hashlib
def load(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bin_ = b[20 + n + 8:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; return hashlib.md5(bin_[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]).hexdigest() + str(a['count']) + a['type'] + str(a['componentType'])
    M = {j['meshes'][nd['mesh']]['name']: {**{k: acc(i) for k, i in j['meshes'][nd['mesh']]['primitives'][0]['attributes'].items()}, 'ix': acc(j['meshes'][nd['mesh']]['primitives'][0]['indices'])} for nd in j['nodes'] if 'mesh' in nd}
    I = {im['name']: hashlib.md5(bin_[j['bufferViews'][im['bufferView']].get('byteOffset', 0):][:j['bufferViews'][im['bufferView']]['byteLength']]).hexdigest() for im in j['images']}
    return M, I, j
A, IA, ja = load(sys.argv[1]); B, IB, jb = load(sys.argv[2])
bad = [k for k in A if A[k] != B.get(k)] + [k for k in IA if IA[k] != IB.get(k)] + [k for k in ('bones', 'half', 'bind', 'parts', 'shx') if ja['extras'][k] != jb['extras'].get(k)]
print('old meshes', len(A), 'new meshes', len(B), 'added', sorted(set(B) - set(A)), 'images added', sorted(set(IB) - set(IA)), 'DIFFERENT', bad)
assert not bad
