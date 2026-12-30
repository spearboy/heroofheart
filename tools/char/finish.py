"""마무리: 표정 애니메이션(Blender 액션)과 GLB 용량 줄이기"""
import json, struct
import numpy as np
import bpy

CLIPS = {   # 표정 이름 → [(초, {모양키: 값})]
    'face_idle': [(0, {}), (1.1, {'lookX': .25}), (2.3, {'lookX': .25, 'up': .15}), (2.38, {'blinkL': 1, 'blinkR': 1}), (2.52, {}), (4.0, {'lookX': -.35, 'lookY': -.1}), (5.6, {'lookX': -.3, 'frown': .2}), (5.68, {'blinkL': 1, 'blinkR': 1}), (5.8, {}), (5.95, {'blinkL': .9, 'blinkR': .9}), (6.1, {}), (8.0, {})],
    'face_fight': [(0, {'frown': 1, 'blinkL': .22, 'blinkR': .22, 'grit': .4}), (1.2, {'frown': 1, 'blinkL': .30, 'blinkR': .30, 'grit': .6}), (1.9, {'frown': .9, 'blinkL': .2, 'blinkR': .2, 'grit': .4}), (1.96, {'frown': 1, 'blinkL': 1, 'blinkR': 1, 'grit': .4}), (2.08, {'frown': 1, 'blinkL': .22, 'blinkR': .22, 'grit': .4}), (2.6, {'frown': 1, 'blinkL': .22, 'blinkR': .22, 'grit': .4})],
    'face_hurt': [(0, {'frown': .9, 'blinkL': .55, 'blinkR': .7, 'grit': 1, 'open': .2}), (.7, {'frown': 1, 'blinkL': .8, 'blinkR': 1, 'grit': 1, 'open': .45}), (1.4, {'frown': .9, 'blinkL': .55, 'blinkR': .7, 'grit': 1, 'open': .2})],
    'face_strain': [(0, {'frown': .7, 'up': .1, 'grit': .8, 'blinkL': .12, 'blinkR': .12}), (.8, {'frown': .8, 'grit': 1, 'blinkL': .2, 'blinkR': .2}), (1.6, {'frown': .7, 'up': .1, 'grit': .8, 'blinkL': .12, 'blinkR': .12})]}

def faces(o, fps=30):
    K = o.data.shape_keys; K.animation_data_create(); bpy.context.scene.render.fps = fps
    for n, seq in CLIPS.items():
        act = bpy.data.actions.new(n); act.use_fake_user = True; K.animation_data.action = act
        for t, v in seq:
            for k in K.key_blocks[1:]: k.value = v.get(k.name, 0); k.keyframe_insert('value', frame=t * fps)
        tr = K.animation_data.nla_tracks.new(); tr.name = n; tr.strips.new(n, 0, act); K.animation_data.action = None; tr.mute = False
    for k in K.key_blocks[1:]: k.value = 0

def shrink(path):
    """좌표 int16, 법선 int8, UV uint16, 가중치 uint8 (KHR_mesh_quantization). 좌표가 ±1m 를 넘으면(긴 무기) 모든 메시를 같은 배율로 줄이고 묶음 행렬에서 되돌린다"""
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[20 + n + 8:]; bv = j['bufferViews']; T = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; C = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
    def read(a): v = bv[a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); c = C[a['type']]; return np.frombuffer(B, T[a['componentType']], a['count'] * c, o).reshape(-1, c)
    pos = {p['attributes']['POSITION'] for m in j['meshes'] for p in m['primitives']}; mor = {t['POSITION'] for m in j['meshes'] for p in m['primitives'] for t in p.get('targets', []) if 'POSITION' in t}; ibm = {s['inverseBindMatrices'] for s in j.get('skins', [])}
    big = max(1., *(float(abs(read(j['accessors'][i])).max()) for i in pos)) * (1 + 1e-6 * any(abs(read(j['accessors'][i])).max() > 1 for i in pos))
    if big > 1:
        B = bytearray(B)
        def scale(o, n, k): B[o:o + 4 * n] = (np.frombuffer(bytes(B[o:o + 4 * n]), '<f4') * k).astype('<f4').tobytes()
        for i in pos | mor | ibm:
            a = j['accessors'][i]
            if 'bufferView' in a: o = bv[a['bufferView']].get('byteOffset', 0) + a.get('byteOffset', 0); x = read(a).copy(); x = x / big if i not in ibm else x * np.r_[[big] * 12, [1.] * 4]; B[o:o + x.size * 4] = x.astype('<f4').tobytes()
            if 'sparse' in a: q = a['sparse']['values']; scale(bv[q['bufferView']].get('byteOffset', 0) + q.get('byteOffset', 0), a['sparse']['count'] * 3, 1 / big)
            if 'min' in a and i not in ibm: a['min'], a['max'] = [v / big for v in a['min']], [v / big for v in a['max']]
        B = bytes(B)
    out = bytearray(); nv = []
    def put(data, target=None):
        while len(out) % 4: out.append(0)
        nv.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data), **({'target': target} if target else {})}); out.extend(data); return len(nv) - 1
    kind = {}
    for m in j['meshes']:
        for p in m['primitives']:
            for k, a in p['attributes'].items(): kind[a] = k
            kind[p['indices']] = 'index'
    for i, a in enumerate(j['accessors']):
        k = kind.get(i, '')
        if 'sparse' in a:
            s = a['sparse']
            for q, c in ((s['indices'], 1), (s['values'], C[a['type']])): v = bv[q['bufferView']]; o = v.get('byteOffset', 0) + q.get('byteOffset', 0); q['bufferView'] = put(B[o:o + np.dtype(T[q.get('componentType', a['componentType'])]).itemsize * s['count'] * c]); q.pop('byteOffset', None)
        if 'bufferView' not in a: continue
        x = read(a); a.pop('byteOffset', None)
        def pad(y): w = y.shape[1] * y.itemsize; e = -w % 4 // y.itemsize; return np.pad(y, ((0, 0), (0, e))), w + e * y.itemsize
        if k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'WEIGHTS_0'):
            if k == 'POSITION': assert abs(x).max() <= 1, '좌표가 1m 를 넘음'; y = np.round(x * 32767).astype('<i2'); ct = 5122; a['min'], a['max'] = y.min(0).tolist(), y.max(0).tolist()
            elif k == 'NORMAL': y = np.round(x * 127).astype('i1'); ct = 5120
            elif k == 'TEXCOORD_0': y = np.round(np.clip(x, 0, 1) * 65535).astype('<u2'); ct = 5123
            else: y = np.round(x * 255).astype(int); y[np.arange(len(y)), y.argmax(1)] += 255 - y.sum(1); y = y.astype('u1'); ct = 5121
            y, st = pad(y); a.update(componentType=ct, normalized=True, bufferView=put(y.tobytes(), 34962))
            if st != y.shape[1] * 0 + C[a['type']] * np.dtype(T[ct]).itemsize: nv[a['bufferView']]['byteStride'] = st
        else: a['bufferView'] = put(np.ascontiguousarray(x).tobytes(), 34963 if k == 'index' else 34962 if k else None)
    for im in j.get('images', []): v = bv[im['bufferView']]; o = v.get('byteOffset', 0); im['bufferView'] = put(B[o:o + v['byteLength']])
    while len(out) % 4: out.append(0)
    j['bufferViews'] = nv; j['buffers'] = [{'byteLength': len(out)}]
    for k in ('extensionsUsed', 'extensionsRequired'): j[k] = sorted(set(j.get(k, []) + ['KHR_mesh_quantization']))
    js = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(path, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(out)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(out)) + b'BIN\0' + bytes(out)); return len(b), 28 + len(js) + len(out)
