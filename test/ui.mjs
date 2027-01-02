// 모드, 상태창, 임무 창, 저장, 술래잡기 잠금
import { G, E, H, key } from './env.mjs';
const { events: V, stats: T, tag, time, cityMod: C } = G.mods, S = G.S;
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
const run = (n) => { for (let i = 0; i < n; i++) G.frame(1 / 60); }, click = (b) => H['el:mousedown'].forEach((f) => f({ button: b })), tap = (c) => { key(c); key(c, false); };
G.pause(true); G.setChar(0);
ok('첫 저장은 4월 1일 밤 8시', time.label().startsWith('4월 1일  오후 8:00'));
G.start(); run(5);
const modes = []; for (let i = 0; i < 4; i++) { modes.push(+S.swing + '' + +S.fight); tap('KeyT'); }
ok('모드 순환 ' + modes, modes.join() === '10,01,00,10' && S.fight);
click(0); ok('왼클릭 공격', !!S.atk); run(60);
run(10); const tip = E('hint').textContent; run(250); ok('전투 안내는 4초 뒤 사라짐', tip.includes('연속 공격') && !E('hint').textContent);
tap('Tab'); const atk = S.atkN; ok('상태창 열림', !E('panel').hidden && E('panel').innerHTML.includes('애셔'));
click(0); tap('Digit1'); ok('창이 열리면 공격 차단', S.atkN === atk && !S.cast && T.me().add[0] === 0);
T.gain(5000); const lv = T.me().lv; tap('Digit1'); tap('Digit5'); run(2);
ok('스탯 분배', T.me().add.join() === '1,0,0,0,1' && T.points() === lv - 3 && E('panel').innerHTML.includes('(+1)'));
key('KeyW'); const p = S.p.clone(); run(30); ok('창이 열리면 이동 멈춤', Math.hypot(S.p.x - p.x, S.p.z - p.z) < 0.3); key('KeyW', false);
tap('Tab'); ok('상태창 닫힘', E('panel').hidden && E('panel').hidden);
tap('Digit1'); ok('스킬 사용', !!S.cast); run(90);
const b = C.BASES[3]; S.p.set(b.x, S.p.y, b.z + 9.4); S.p.y = 1.1; S.v.set(0, 0, 0); S.prev.copy(S.p); run(40);
ok('기지 안내', E('hint').textContent.startsWith('F')); {
  // 기지 창 세 탭: 임무, 기술 강화, 레이드
  const { craft: C2, raid: R2, boss: Q2 } = G.mods, html = () => E('panel').innerHTML; tap('KeyF'); tap('KeyD'); run(2);
  ok('기술 강화 탭', html().includes('class="on">기술 강화') && html().split('class="pip"').length === 6 && C2.MAT.every((m) => html().includes(m[0])));
  T.me().mat.fill(0); tap('Digit1'); run(2); ok('모자란 재료와 얻는 곳을 알려 줌', html().includes('부족한 재료') && T.me().up[0] === 0);
  T.me().mat.fill(99); tap('Digit1'); run(2); ok('강화', T.me().up[0] === 1 && html().includes('강화 1단계')); T.me().up.fill(0);
  tap('ArrowRight'); run(2); ok('레이드 탭은 1장부터, 첫 간부만 이름이 보인다', html().split('class="foe').length === 4 && html().includes(Q2.BOSS[0].ko) && !html().includes(Q2.BOSS[1].ko) && html().includes('단서'));
  tap('Digit2'); run(1); ok('모르는 이름은 고를 수 없음', html().includes('앞선 간부')); tap('Digit1'); run(1); tap('Digit1'); run(1); ok('단서가 모자라면 시작할 수 없음', R2.RAID.st === 'off' && !E('panel').hidden && !html().includes('바로 시작')); tap('KeyA');
  T.me().won.fill(1); tap('KeyS'); tap('KeyS'); tap('KeyS'); run(2); ok('4장은 네크로스 한 명', html().includes(Q2.BOSS[9].ko) && html().split('class="foe').length === 2);
  tap('Digit1'); run(2); ok('빌런 소개', html().includes(Q2.BOSS[9].text) && html().includes('바로 시작') && !html().includes('함께할 사람 모으기'));
  G.net.live = true; run(1); ok('방에서는 모으기도 보임', html().includes('함께할 사람 모으기')); G.net.live = false; tap('KeyA'); tap('KeyS'); tap('Digit2'); tap('Digit1'); run(3); T.me().won.fill(0); ok('바로 시작', E('panel').hidden && R2.RAID.st === 'intro' && R2.RAID.k === 1);
  for (let i = 0; i < 1200 && R2.RAID.st !== 'fight'; i++) run(1); run(1); ok('빌런 체력 막대', !E('boss').hidden && E('bn').textContent.includes(Q2.BOSS[1].ko)); R2.stopRaid(); run(2); ok('끝나면 막대도 사라짐', E('boss').hidden);
  S.hp = S.hpMax; S.down = 0; S.p.set(b.x, 1.1, b.z + 9.4); S.v.set(0, 0, 0); S.prev.copy(S.p); run(40); tap('KeyF'); tap('KeyA'); tap('KeyF'); tap('KeyF'); while (!html().includes('class="on">임무')) { tap('KeyD'); run(1); } tap('KeyF');
}
tap('KeyF'); ok('임무 창', !E('panel').hidden && E('panel').innerHTML.includes('기지') && E('panel').innerHTML.includes('class="goal"')); tap('Digit1');
ok('첫 줄은 단서 임무', V.EV.length === 1 && V.EV[0].cl?.join() === '0,0' && V.EV[0].k === 'story'); { const A = G.mods.tale, e = V.EV[0], k = () => T.me().clue[0];
  V.note('end', e, true); ok('마치면 조각 하나와 문서', k() === 1 && E('doc').innerHTML.includes('단서 1/3') && !A.opened(0)); V.note('end', e, true); V.note('end', e, true); ok('조각 셋이면 레이드가 열림', k() === 3 && A.opened(0) && !A.opened(1) && A.lead() === null && E('doc').innerHTML.includes('볼가 레이드가 열렸습니다')); V.note('end', e, true); ok('넷째 조각은 없음', k() === 3);
  V.note('end', { ...e, cl: [4, 0] }, true); ok('다른 간부의 단서는 얻지 않음', T.me().clue[4] === 0); T.me().won[0] = 1; ok('쓰러뜨리면 다음 간부', A.next() === 1 && A.lead().k === 1 && A.lead().s === 0); T.me().won[0] = 0; T.me().clue.fill(0); }
V.resetEvents(); tap('KeyF'); tap('Digit2');
ok('임무 수락', E('panel').hidden && V.EV.length === 1 && V.EV[0].quest); run(20); ok('추적 표시', E('track').textContent.startsWith('임무'));
S.hp = S.hpMax * 0.1; run(2); ok('저체력 가장자리', +E('red').style.opacity > 0.3); tap('KeyM'); run(2); tap('KeyM');
G.toMenu();
E('q[name=gm]:checked').value = 'tag'; G.start(); run(3);
ok('술래잡기 시작', tag.TAG.on && !V.EV.length && S.swing);
tap('KeyT'); tap('Digit1'); tap('KeyG'); const at = S.p.clone(); tap('KeyR'); ok('술래잡기에서 전투와 전환, 되돌리기 막힘', S.swing && !S.fight && !S.cast && !(S.cd > 0) && S.p.distanceTo(at) < 0.1);
run(60); tap('KeyM'); run(2); tap('KeyM'); ok('술래잡기 표시', E('tag').textContent.includes('술래'));
E('q[name=gm]:checked').value = 'city'; G.toMenu(); G.start(); run(3); ok('자유 도시로 복귀', !tag.TAG.on && !G.net.players.size);
// 키 변경
G.toMenu(); const pick = (k) => E('keys').onclick({ target: { closest: () => ({ dataset: { k } }) } });
pick('KeyT'); key('KeyP'); key('KeyP', false); G.start(); run(2);
tap('KeyT'); const stay = S.swing; tap('KeyP'); ok('새 키로 동작, 옛 키는 해제', stay && S.fight); run(2); ok('안내에 새 키 이름', E('view').textContent.includes('(P)'));
G.toMenu(); pick('Digit1'); key('Digit2'); pick('KeyM'); key('Escape'); G.start(); run(2); if (!S.fight) tap('KeyP'); S.sk.fill(0); tap('Digit1');
ok('겹치면 맞바꿈, Esc 는 취소', S.cast?.i === 1 && E('kc1').textContent !== '' && JSON.parse(localStorage.neonhartKeys).bind.Digit2 === 'Digit1' && JSON.parse(localStorage.neonhartKeys).bind.KeyM === 'KeyM');
E('sens').value = '2'; E('sens').oninput(); const save = localStorage.neonhartKeys; E('keyreset').onclick(); ok('기본값으로', JSON.parse(localStorage.neonhartKeys).bind.KeyT === 'KeyT');
localStorage.neonhartKeys = save; G.mods.input.loadKeys(); ok('키 저장 복원', E('keys').innerHTML.includes('<kbd>P</kbd>') && E('sens').value === 2);
localStorage.neonhartKeys = '{"bind":{"KeyT":"Escape"},"sens":1e9}'; G.mods.input.loadKeys(); ok('망가진 키 저장 무시', E('keys').innerHTML.includes('<kbd>T</kbd>') && E('sens').value === 1);
{ const old = Object.fromEntries(Object.keys(JSON.parse(save).bind).filter((k) => k !== 'KeyZ').map((k) => [k, k])); localStorage.neonhartKeys = JSON.stringify({ bind: { ...old, KeyT: 'KeyZ', KeyM: 'KeyP' }, sens: 1 }); G.mods.input.loadKeys(); const n = G.mods.input.keyName; ok(`급정지 전에 저장한 키 유지: 모드 ${n('KeyT')}, 지도 ${n('KeyM')}, 급정지 ${n('KeyZ')}`, n('KeyT') === 'Z' && n('KeyM') === 'P' && !['Z', 'P'].includes(n('KeyZ'))); localStorage.neonhartKeys = '{}'; G.mods.input.loadKeys(); }
// 캐릭터 칸
G.toMenu(); T.wipe();
const K = 'neonhartSlots', file = () => JSON.parse(localStorage[K]), card = (a, i) => E('cards').onclick({ target: { closest: () => ({ dataset: { a, i: '' + i } }) } }), hero = (c) => (E('q[name=ch]:checked').value = '' + c);
const make = (k, i, c) => { E('t' + k).onclick(); hero(c); card('new', i); E('make').onclick(); };
E('go').onclick(); ok('칸을 고르지 않으면 시작 불가', S.mode === 'menu' && E('need').textContent.includes('싱글 플레이 칸'));
make('solo', 0, 2); ok('솔로 칸 만들기', T.me().c === 2 && G.me.ci === 2 && file().solo[0].c === 2 && file().sel.solo === 0 && E('cards').innerHTML.includes('제피라'));
E('go').onclick(); run(2); ok('시작', S.mode === 'play' && time.T.h < 20.1); T.gain(500); T.spend(2); const L2 = T.me().lv; time.T.h = 33; V.law[4] = 12; G.toMenu();
E('mk').onclick(); ok('솔로 칸만 있으면 멀티 불가', !G.net.peer && E('need').textContent.includes('멀티 플레이 칸') && !E('mk').disabled);
make('solo', 1, 4); ok('칸마다 도시가 따로', time.T.h === 20 && V.law[4] === 70 && T.me().lv === 1); make('multi', 1, 1); T.gain(300); const L3 = T.me().lv; T.save();
ok('솔로와 멀티 분리', file().solo[0].lv === L2 && file().solo[1].lv === 1 && file().multi[1].lv === L3 && !file().multi[1].city && !file().multi[0]);
time.T.h = 77; T.save(); E('tsolo').onclick(); card('pick', 0); ok('저장 복원', T.me().lv === L2 && T.me().add[2] === 1 && time.T.h === 33 && V.law[4] === 12);
G.mods.game.enter('multi'); ok('멀티는 4월 1일 밤 8시부터', time.T.h === 20 && T.me().lv === L3 && G.me.ci === 1);
G.net.live = true; E('tsolo').onclick(); card('pick', 0); ok('방에 있으면 캐릭터 고정', T.picked().k === 'multi'); G.start(); run(2); E('leave').onclick(); ok('방을 나가면 이어 하기 없음', S.mode === 'menu' && E('back').hidden && !G.net.live);
E('tsolo').onclick(); card('del', 1); ok('한 번 누르면 그대로', !!file().solo[1]); card('del', 1); ok('두 번 누르면 삭제', !file().solo[1] && !!file().solo[0] && !!file().multi[1]);
const f = file(); f.solo[0].add = [99, 0, 0, 0, 0]; f.solo[1] = { ...f.multi[1], city: { h: 'x', law: [null, 1e9], wx: '__proto__' } }; f.solo[2] = 5; f.multi = 'x'; f.sel = { solo: 9 }; f.tab = 'q'; localStorage[K] = JSON.stringify(f); T.load();
ok('망가진 칸 무시', !T.slots('solo')[0] && T.slots('solo')[1].lv === L3 && !T.slots('solo')[2] && T.slots('multi').every((x) => x === null) && T.sel('solo') === null && T.tab() === 'solo');
T.pick('solo', 1); ok('망가진 도시 값 무시', time.T.h === 20 && V.law.every((x) => x === 70));
T.wipe(); delete localStorage[K]; const z = (lv, xp = 0) => ({ lv, xp, add: [0, 0, 0, 0, 0] }); localStorage.neonhartSave = JSON.stringify({ v: 1, h: 50, wx: 'rain', until: 52, white: 0, law: Array(16).fill(33), heroes: [z(3), z(1), z(9), z(1, 5), z(4)] });
G.mods.game.boot(); ok('예전 저장 옮기기', T.slots('solo').map((h) => h.c + ':' + h.lv).join() === '2:9,4:4,0:3' && time.T.h === 50 && V.law[0] === 33 && G.me.ci === 2 && T.slots('solo')[1].city.h === undefined);
{ // 첫 화면: 전체 화면 권유와 버전
  const d = E('full'), root = (document.documentElement = { style: { setProperty() {} }, n: 0, requestFullscreen() { this.n++; return Promise.resolve(); } }), go = () => { G.mods.ui.begin(true); }; d.shown = 0; d.showModal = () => d.shown++; document.fullscreenEnabled = true;
  G.toMenu(); go(); ok('들어오면 전체 화면을 권함', d.shown === 1); E('fully').onclick(); ok('확인하면 전체 화면', root.n === 1); d.onclose(); ok('취소하면 그냥 시작', root.n === 1 && typeof d.onclose === 'function');
  document.fullscreenElement = root; go(); ok('이미 전체 화면이면 묻지 않음', d.shown === 1); document.fullscreenElement = null;
  const page = (await import('fs')).readFileSync(process.env.HTML === 'web' ? 'web/index.html' : process.env.OUT ? `test/out/${process.env.OUT}/index.html` : '네온하르트시티.html', 'utf8'); ok('첫 화면에 버전 표시', page.includes('버전 ' + JSON.parse((await import('fs')).readFileSync('package.json', 'utf8')).version)); }
{ // 이야기: 처음 한 번만, 어느 때 끊어도 게임 상태가 돌아온다
  const A = G.mods.tale, wait = (ms) => new Promise((r) => setTimeout(r, ms)); E('q[name=gm]:checked').value = 'city'; G.toMenu(); G.setChar(1); delete localStorage.heartTale2; G.start(); await A.prep('hero1'); await wait(20); for (let i = 0; i < 60; i++) G.frame(1 / 30);
  ok('처음 나서는 영웅은 과거 장면을 본다', A.at()?.[0] === 0); const y = S.p.y; key('KeyW'); run(20); ok('보는 동안 몸은 멈춤', S.p.y === y && !G.keys?.KeyW); tap('Enter'); run(2); ok('건너뛰면 바로 놀이로', !A.at() && S.mode === 'play'); key('KeyW', false);
  G.toMenu(); G.start(); run(2); ok('두 번째에는 틀지 않음', !A.at()); A.play('c0'); await A.prep('c0'); await wait(20); run(60); G.toMenu(); ok('메뉴로 나가면 장면도 끝', !A.at());
  for (const [n, L] of Object.entries(A.SCENE)) for (const c of L) if (!(c.t > 0) || (c.say || []).some(([t, w, x]) => t >= c.t || !x) || (c.fx || []).some(([t, f]) => t >= c.t || typeof f !== 'function') || (!c.cam && !c.black)) ok('장면표 오류 ' + n, false);
  localStorage.heartTale2 = 'open hero0 hero1 hero2 hero3 hero4'; }
{ // 회상 속 간부는 조각을 받기 전의 사람 모습(src/cast.js): 시민과 같은 목록으로 그려지고, 장면이 끝나면 치워지며, 샷에 now 를 주면 지금 모습으로 나온다. 장면표가 바뀌어도 되게 간부가 나오는 첫 장면을 찾아 쓴다
  const A = G.mods.tale, K = G.mods.peopleMod.skinKit(), wait = (ms) => new Promise((r) => setTimeout(r, ms)), seen = (a) => { const D = K.tex.image.data, C = a.boss.p.look.C; let n = 0; for (let r = 0; r < K.live; r++) if (C.every((v, i) => D[r * 388 + 308 + i] === v)) n++; return n; };
  const n = Object.keys(A.SCENE).find((k) => A.SCENE[k].some((s) => !s.now && (s.cast || []).some((c) => c.w > 9))), keep = A.SCENE[n].map((s) => s.now);
  G.start(); run(2); A.play(n); const c = await A.prep(n), [w, a] = [...c].find(([k, x]) => k < 20 && x?.man) || []; await wait(20); for (let i = 0; i < 4000 && !a?.boss.root.visible; i++) run(1); run(5);
  const y = a ? a.boss.J.head.getWorldPosition(new G.camera.position.constructor()).y - a.boss.root.position.y : 0; ok(`회상의 간부는 사람 모습으로 그려짐(머리 높이 ${y.toFixed(2)}m)`, !!K && !!a && a.boss.root.visible && seen(a) === 1 && y > 0.9 && y < 1.95); // 의자에 앉아 있는 사람도 있다
  G.toMenu(); await wait(5); run(2); ok('장면이 끝나면 사람 모습도 치워짐', !!a && !a.boss.root.parent && !seen(a));
  for (const s of A.SCENE[n]) s.now = 1; A.play(n); const d = await A.prep(n); ok('샷에 now 를 주면 지금 모습', !d.has(w) && d.has(-w) && !d.get(-w)?.man); A.stopTale(); A.SCENE[n].forEach((s, i) => (keep[i] === undefined ? delete s.now : (s.now = keep[i]))); }
{ // 새 칸의 첫 걸음(hud.js firstSteps): 하나씩 알려 주고 해 보면 넘어간다. 그동안 거리의 사건은 미뤄지고, 맡은 임무가 없으면 가까운 기지에 빛기둥과 거리가 붙는다
  const at = () => T.me().tut, lead = () => (E('lead').hidden ? '' : E('lead').innerHTML), put = (x, y, z) => { G.releaseAll(); S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); }, goal = () => E('track').textContent.split('\n').pop(),
    climb = (w) => { put(-230.5, 1.1, -1.4); Object.assign(S, { ground: true, air: 0, fly: false }); G.cam.yaw = S.yaw = Math.PI; key(w); key('ShiftLeft'); const k = at(); run(45); const mid = !!S.wall?.up && at() === k; run(100); key(w, false); key('ShiftLeft', false); return mid; }; // 12m 건물을 달려 올라 옥상까지
  G.toMenu(); T.wipe(); delete localStorage[K]; delete localStorage.neonhartSave; T.load(); E('q[name=gm]:checked').value = 'city'; pick('KeyW'); key('KeyI'); key('KeyI', false); make('solo', 0, 0); ok('새 칸은 첫 걸음부터', at() === 0 && file().solo[0].tut === 0);
  E('go').onclick(); while (!S.swing) tap('KeyT'); put(22, 0.98, -300); run(30); ok('움직이기 안내, 키 이름은 키 바꾸기를 따름: ' + lead(), lead().includes('<kbd>I</kbd>') && !lead().includes('<kbd>W</kbd>') && lead().includes('움직이기'));
  V.conf.crime = true; const t0 = V.evState(); key('KeyI'); run(70); key('KeyI', false); const t1 = V.evState(); ok('걸으면 뛰기 안내: ' + lead(), at() === 1 && lead().includes('뛰기'));
  ok('첫 임무를 맡기 전에는 거리의 사건이 미뤄짐', t1.small === t0.small && t1.next === t0.next && !V.EV.length);
  run(30); key('Space'); run(2); key('Space', false); run(8); ok('뛰면 모드 안내: ' + lead(), at() === 2 && lead().includes('모드 바꾸기'));
  tap('KeyT'); run(2); ok('모드를 바꾸면 벽 오르기 안내: ' + lead(), at() === 3 && lead().includes('<kbd>Shift</kbd>') && lead().includes('벽을 타고 오릅니다'));
  const up = climb('KeyI'); ok('오르는 동안은 그대로, 옥상에 올라서면 줄타기 안내. 스윙 모드가 아니면 돌아오라고 알림: ' + lead(), up && S.p.y > 12 && at() === 4 && lead().includes('스윙 모드로 바꾸세요')); while (!S.swing) tap('KeyT'); run(2); ok('스윙 모드에서는 줄 거는 법', at() === 4 && lead().includes('줄을 겁니다'));
  const swing = () => { put(22, 36, -22); S.v.set(0, 0, 18); S.ground = false; run(3); G.grab(0); run(30); }; swing(); ok('줄을 타면 기지 안내: ' + lead(), at() === 5 && lead().includes('기지') && file().solo[0].tut === 5);
  T.me().tut = 2; const wall = climb('KeyI') && at() === 2; swing(); ok('줄을 타 본 사람은 벽 오르기부터. 오를 때 쥔 사슬은 줄타기로 치지 않음', wall && at() === 3); T.me().tut = 5; T.save();
  put(22, 0.98, -300); run(40); const hb = V.homeBase(), far = hb && Math.round(Math.hypot(hb.x - S.p.x, hb.z + 9.2 - S.p.z)); ok('맡은 임무가 없으면 가까운 기지까지의 거리: ' + goal(), !!hb && hb === V.nearestBase(S.p) && goal() === `기지에서 임무를 받으세요   ${far}m`);
  run(60 * 15); ok('기지 안내는 잠깐만, 단계는 첫 임무까지 남음', lead() === '' && at() === 5);
  G.toMenu(); { const f = file(); f.solo[1] = { ...f.solo[0], tut: 9 }; f.solo[2] = { ...f.solo[0], tut: 2 }; delete f.solo[1].city; delete f.solo[2].city; localStorage[K] = JSON.stringify(f); T.load(); }
  ok('첫 걸음은 칸에 적혀 이어지고, 틀린 값과 예전 저장에는 없음', T.slots('solo')[0].tut === 5 && T.slots('solo')[1].tut === undefined && T.slots('solo')[2].tut === 2);
  card('pick', 1); E('go').onclick(); run(5); ok('예전 저장은 안내 없이 바로 사건이 흐름', lead() === '' && V.evState().small < t1.small); G.toMenu();
  card('pick', 0); E('go').onclick(); put(hb.x, 1.1, hb.z + 9.4); run(40); ok('기지 앞에서는 빛기둥 자리가 발밑', V.homeBase() === hb && goal().endsWith('   0m')); tap('KeyF'); tap('Digit2'); run(3);
  ok('첫 임무를 맡으면 첫 걸음이 끝나고 기지 안내도 꺼짐', V.EV.some((e) => e.quest) && at() === undefined && !('tut' in file().solo[0]) && V.homeBase() === null && lead() === '');
  V.conf.crime = false; V.resetEvents(); E('keyreset').onclick(); G.toMenu();
  make('multi', 0, 1); G.start(); while (!S.swing) tap('KeyT'); put(22, 0.98, -300); run(30); T.me().tut = 1; run(2); key('Space'); run(2); key('Space', false); run(70); ok('카르돈은 뛰어서 떠올라도 모드 안내를 건너뛰지 않음: ' + lead(), S.fly && at() === 2 && lead().includes('비행, 전투, 일반'));
  T.me().tut = 3; run(2); const air = lead(); ok('떠 있는 카르돈에게는 내려서라고, 땅에서 올라 옥상에서 날면 기지 안내: ' + air, S.fly && air.includes('<kbd>C</kbd>') && air.includes('내려서서') && climb('KeyW') && at() === 5); G.toMenu(); T.wipe(); }
let sum = 0; for (let i = 0; i < 100; i++) sum += T.trickXp(3); ok('곡예 경험치 상한', sum <= 12);
process.exit();
