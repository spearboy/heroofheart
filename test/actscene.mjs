// 몸짓 점검용 장면(test/acting.mjs 와 사진 찍는 도구가 함께 쓴다). 게임에는 들어가지 않는다. scenes(G) 는 브라우저 안에서도 그대로 불린다
export const scenes = (G) => {
  const W = G.camera.position.constructor,
    C = (x, y, z) => new W(x, y, z - 44),
    P = (x, z) => C(x, 0.14, z),
    day = { set: 'ruin', h: 12, cu: false },
    row = (ws, z, f = () => ({}), gap = 0.95) => ws.map((w, i) => ({ w, p: P((i - (ws.length - 1) / 2) * gap, z), y: 0, ...f(w, i) })),
    wide = (x, z, d, fov = 34, y = 1.25, ty = 1.0) => [C(x, y, z + d), C(x, y, z + d), C(x, ty, z), C(x, ty, z), fov];
  const S = {};
  // 1 사고 전의 다섯과 조연
  S.x_five = [{ ...day, t: 7, cam: wide(0, 12, 5.2, 33), cast: row([20, 21, 22, 23, 24], 12) }];
  S.x_folk = [{ ...day, t: 7, cam: wide(0, 12, 5.6, 36), cast: row(['리오', '미아', '할머니', '아이', '경찰', '조직원', '조직원'], 12, () => ({}), 0.85) }];
  S.x_cast1 = [{ ...day, t: 7, cam: wide(0, 12, 5.6, 36), cast: row(['토멘', '리제', '하겐', '오딜', '바스티', '니코'], 12, () => ({}), 0.9) }];
  S.x_cast2 = [{ ...day, t: 7, cam: wide(0, 12, 5.6, 36), cast: row(['악사', '신호수', '라마', '심부름꾼', '볼프', '이리스'], 12, () => ({}), 0.9) }];
  // 2 자세: 서 있다가 1.5초에 바꾸고 5초에 일어선다
  const st = (w, n, o) => ({ w, do: [[1.5, n], [5.5, 'stand']], ...o });
  S.x_st1 = [{ ...day, t: 8, cam: [C(-2.4, 1.3, 17), C(-2.4, 1.3, 17), C(0, 0.75, 12), C(0, 0.75, 12), 36], cast: [20, 21, 24, 23, '미아'].map((w, i) => ({ p: P((i - 2) * 1.15, 12), y: 0.25, ...st(w, ['sit', 'perch', 'lean', 'crouch', 'kneel'][i]) })) }];
  S.x_st2 = [{ ...day, t: 8, cam: [C(-3.4, 1.9, 17), C(-3.4, 1.9, 17), C(0, 0.5, 12), C(0, 0.5, 12), 40], cast: [20, 21, 19, 22].map((w, i) => ({ p: P((i - 1.5) * 1.5, 12), y: 0.25, ...st(w, ['lie', 'prone', 'slump', 'sit'][i]) })) }];
  S.x_st3 = [{ ...day, t: 6, cam: [C(-3.4, 1.6, 17), C(-3.4, 1.6, 17), C(0, 0.6, 12), C(0, 0.6, 12), 40], cast: [[19, 'sit'], [0, 'sit'], [2, 'kneel'], [3, 'slump'], ['아이', 'sit']].map(([w, s], i) => ({ p: P((i - 2) * 1.2, 12), y: 0.25, w, st: s })) }];
  // 3 길: 걷기, 달리기, 절뚝, 뒷걸음, 돌아서기
  S.x_walk = [{ ...day, t: 11, cam: [C(-4, 1.7, 20), C(-4, 1.7, 20), C(0, 0.8, 12), C(0, 0.8, 12), 40], cast: [
    { w: 20, p: P(-3, 12), y: 0, move: [[1, P(0.5, 12.5), 0, 'walk'], [7, P(-3, 10.5), 0.4, 'walk']], do: [[4.8, 'sit']] },
    { w: 22, p: P(3, 9), y: PI_(-0.5), move: [[1, P(-3, 8.5), 0, 'run'], [5, P(2.5, 9), 0, 'run']] },
    { w: 21, p: P(2, 13.5), y: 0, move: [[1.2, P(3.4, 11.5), -1.2, 'limp'], [6, P(2, 13.5), 0, 'back']] },
    { w: 3, p: P(-1.2, 14), y: 0, move: [[1, P(-1.2, 11), 0], [5, P(-2.2, 14), 0]] },
    { w: '미아', p: P(0, 10.6), y: 0, move: [[0.5, P(2, 13), 0, 'run'], [5, P(0, 10.6), 0, 'walk']] },
  ] }];
  function PI_(k) { return Math.PI * k; }
  // 4 몸짓: 배우 넷이 차례로. ms 는 점검이 몸짓을 하나씩 바꿔 넣는 자리
  const G4 = [['open', 'chop', 'chin', 'neck', 'hips'], ['point', 'fist', 'brow', 'chest', 'cross'], ['shrug', 'reach', 'wipe', 'wave', 'pocket'], ['clutch', 'cough', 'laugh', 'flinch', 'table'], ['down', 'push', 'sigh', 'recoil', 'whisper']];
  for (const [n, ws] of [['x_mv1', [20, 21, 24, 13, 22]], ['x_mv2', [0, 1, 4, 3, 2]]]) S[n] = [{ ...day, t: 16.5, cam: wide(0, 12, 5.4, 33), cast: row(ws, 12, (w, i) => ({ do: [...G4[i].map((g, j) => [0.8 + j * 3.1, g, 1, 1.9]), [15.4, 'free']] }), 1.05) }];
  // 5 물건과 하는 동작
  S.x_do1 = [{ ...day, t: 9, cam: [C(-3.2, 1.5, 15.5), C(-3.2, 1.5, 15.5), C(0, 0.8, 12), C(0, 0.8, 12), 42], cast: [
    { w: 20, p: P(-2.2, 12), y: 0.3, do: [[0.5, 'crouch'], [2, 'crank'], [5, 'stand']] },
    { w: 21, p: P(-0.8, 12), y: 0.3, hold: 'badge', do: [[1, 'place', 0.75], [4, 'crank']] },
    { w: 24, p: P(0.6, 12), y: 0.3, do: [[1, 'lift', 1, 4]] },
    { w: 20, p: P(2, 12), y: 0.3, do: [[1, 'pull'], [2.4, 'pull'], [3.8, 'pull']] },
    { w: '조직원', p: P(3.3, 12), y: 0.3, do: [[1, 'pound'], [3.5, 'pin'], [6, 'pound']] },
  ] }];
  S.x_do1[0].cast[3].w = 23;
  S.x_stab = [{ ...day, t: 8, cam: [C(-3.6, 1.3, 12.2), C(-3.6, 1.3, 12.2), C(0, 0.8, 12.4), C(0, 0.8, 12.4), 40], cast: [
    { w: 20, p: P(0, 12.3), y: 0, do: [[2.55, 'stabbed']] },
    { w: 16, p: P(0, 10), y: 0, hold: 'knife', move: [[0.3, P(0, 11.25), 0]], do: [[2, 'stab'], [5, 'drop']] },
  ] }, { ...day, t: 6, cam: [C(-3.6, 1.3, 12.2), C(-3.6, 1.3, 12.2), C(0, 0.8, 11.8), C(0, 0.8, 11.8), 40], cast: [
    { w: 21, p: P(0, 12.3), y: 3.14, do: [[1.2, 'fall']] },
    { w: '조직원', p: P(0, 11.55), y: 0, do: [[0.9, 'push']] },
  ] }];
  // 6 그네와 묶인 의자
  S.x_hang = [{ set: 'lit', amb: { house: 1 }, h: 20.9, cu: false, t: 8, cam: [C(-6, 8.2, 3.6), C(-6, 8.2, 3.6), C(0, 8, 0), C(0, 8, 0), 40], cast: [{ w: 22, p: C(0, 8.5, 0), y: 0, swing: 1 }, { w: '리오', p: C(1.6, 9.2, 0), y: 0, st: 'hangknee' }, { w: 2, p: C(-1.6, 9.2, 0), y: 0, st: 'hang' }] },
    { set: 'lit', amb: { house: 1 }, h: 20.9, cu: false, t: 5, cam: [C(-6, 8.2, 3.6), C(-6, 8.2, 3.6), C(0, 8, 0), C(0, 8, 0), 40], cast: [{ w: '리오', p: C(0, 8.5, 0), y: 0, swing: 1, st: 'hangknee' }, { w: 22, p: C(1.6, 9.2, 0), y: 0, st: 'hang' }] }];
  const seat = G.mods.tale.SCENE.hero3?.flatMap((x) => (x.set === 'ship' ? x.cast || [] : [])).find((c) => c.w === 3 && c.f);
  if (seat) { const q = (x, y, z) => seat.p.clone().add(new W(x, y, z)); S.x_bound = [{ set: 'ship', amb: { deck: 0.9 }, h: 12, cu: false, t: 6, cam: [q(1.6, 1.3, -2.2), q(1.6, 1.3, -2.2), q(0, 0.95, 0), q(0, 0.95, 0), 40], cast: [{ w: 23, p: seat.p.clone(), y: seat.y, st: 'bound' }, { w: 12, p: q(-1.3, 0.24, -1.1), y: 0.9 }] }]; }
  // 7 물건
  const it = ['phone', 'radio', 'paper', 'photo', 'badge', 'envelope', 'glove', 'cup', 'umbrella', 'flower', 'lantern', 'knife', 'lighter', 'case', 'ticket', 'chain'];
  S.x_hold = [0, 1].map((k) => ({ ...day, t: 5, cam: wide(0, 12, 5.6, 36), cast: it.slice(k * 8, k * 8 + 8).map((h, i) => ({ w: [20, 21, 22, 23, 24, '경찰', '오딜', 13][i], p: P((i - 3.5) * 0.8, 12), y: 0, hold: h, do: [[3.2, i % 2 ? 'drop' : 'place', i % 2 ? undefined : 0.75]] })) }));
  // 8 말하기: 얼굴 컷과 정해 둔 컷, 눈길
  const say = [[0.6, 21, '청장님, 그 창고에는 아직 아이가 있습니다.', 17, 0, 0, 'point'], [5.4, 17, '그 이야기는 끝났네. 자네는 배지만 두고 나가면 돼.', 21, 0, 0, 'cross', 'down'], [11.6, 21, '그럼 이건, 여기 두고 가겠습니다.', 17, 0, 0, 'place'], [16.5, '미아', '아저씨, 저 사람이 거짓말했어요?', 21, 0, 0, 'point', 'nod'], [21.5, '조직원', '꼬마야, 저리 가 있어.', '미아', 1, 0, 'chop', 'recoil']];
  S.x_talk = [{ set: 'ruin', h: 15, t: 26, cam: [C(-2.5, 1.6, 15.6), C(-2.2, 1.6, 15.2), C(0, 1.1, 12), C(0, 1.1, 12), 40], say, cuts: [[12.6, 1.6, C(-0.9, 1.35, 12.2), C(-0.8, 1.2, 12.1), C(-0.35, 0.95, 12.35), C(-0.35, 0.92, 12.35), 30]], cast: [
    { w: 21, p: P(-0.8, 12), y: 1.57, hold: 'badge', look: [[24.5, '조직원']] },
    { w: 17, p: P(0.9, 12), y: -1.57, st: 'sit' },
    { w: '미아', p: P(-0.2, 13.4), y: 2.4 },
    { w: '조직원', p: P(1.2, 13.3), y: -2 },
  ] }];
  return S;
};
