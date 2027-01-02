import { $, CALM, G, S, cam, clamp, sin } from './core.js';
import { sfx } from './audio.js';
import { D, MAXLV, STAT, me, need, points, save, spend, total } from './stats.js';
import { EV, KIND, accept, alarm, atBase, evName, goalText, homeBase, jackCar, lawHere, offers, played } from './events.js';
import { canRetry, gauge } from './mission.js';
import { ZONES, zoneAt } from './city.js';
import { SK } from './combat.js';
import { alive, foes } from './foes.js';
import { label } from './time.js';
import { keyName as key } from './input.js';
import { SNARE_CD, TAG, seat, snareAt, tagger, watched } from './tag.js';
import { MAT, MAXUP, cost, gain5, lack, matIcon, skillAt, upgrade } from './craft.js';
import { B, LIVES, RAID, ask, lobbyText, raidLv } from './raid.js';
import { M, MT, board, gimText } from './gimmick.js';
import { BOSS } from './boss.js';
import { HOOK, icon, skillIcons } from './ui.js';
import { net } from './net.js';
import { CHARS } from './rig.js';
import { CLUE, PART, partOf } from './story.js';
import { docHtml, lead, next, opened } from './tale.js';
import { canRide, nearBike } from './ride.js';

export function msg(t) {
  $('msg').textContent = t;
  $('msg').style.opacity = 1;
  G.msgT = 1.4;
}
/* 값이 바뀔 때만 화면을 고친다 */
const old = {};
const once = (k, v, f) => {
  if (old[k] !== v) {
    old[k] = v;
    f(v);
  }
};
const txt = (id, t) => once('t' + id, t, () => ($(id).textContent = t)),
  bar = (id, u) => once('b' + id, u.toFixed(3), (v) => ($(id).style.transform = `scaleX(${v})`)),
  see = (id, u) => once('o' + id, u.toFixed(2), (v) => ($(id).style.opacity = v)),
  cover = (id, u) => once('c' + id, u.toFixed(2), (v) => ($(id).style.transform = `scaleY(${v})`)), // 재사용 대기: 아래부터 차오른 그늘이 걷힌다
  show = (id, on) => once('h' + id, !!on, (v) => ($(id).hidden = !v));
const big = (n) => (n < 1e4 ? String(Math.round(n)) : (n / 1e4).toFixed(1) + '만');
let dpsT = 0;
const clock = (s) => `${(s / 60) | 0}:${String(Math.max(0, s | 0) % 60).padStart(2, '0')}`;
/* 레이드 결과 판: 쓰러짐 컷이 끝나 조작 화면이 돌아올 때 가운데에 띄웠다가 걷는다(raid.js 의 ending). 숫자는 딜량 미터기의 것 그대로다. 얻은 것 없이 부르면 진 판이다 */
let resT = 0;
export function raidResult(xp, got) {
  const q = BOSS[RAID.k],
    L = board(),
    sum = L.reduce((a, r) => a + r.d, 0) || 1;
  $('res').style.setProperty('--b', '#' + q.c.toString(16).padStart(6, '0'));
  $('rss').textContent = q.sub;
  $('rsh').textContent = `${q.ko} ${got ? '격파' : '토벌 실패'}`;
  $('rst').textContent = `걸린 시간 ${clock(MT.t)}     레벨 ${RAID.lv}${got ? '' : `     남은 체력 ${Math.ceil((B.hp / B.max) * 100)}%`}`;
  for (let i = 0; i < 5; i++) {
    const r = L[i],
      e = $('rs' + i);
    if ((e.hidden = !r)) continue;
    e.style.setProperty('--c', '#' + CHARS[r.ci ?? 0].col[4].toString(16).padStart(6, '0'));
    e.classList.toggle('me', r.id === net.id);
    $('rsi' + i).style.transform = `scaleX(${(r.d / (L[0].d || 1)).toFixed(3)})`;
    $('rsn' + i).textContent = r.name || '참가자'; // 이름은 남이 정한 글이라 글자로만 넣는다
    $('rsd' + i).textContent = `${big(r.d)}   ${Math.round((r.d / sum) * 100)}%`;
    $('rsf' + i).textContent = `쓰러짐 ${r.f || 0}번`;
  }
  $('rsg').innerHTML = got ? `<span>경험치 <b>+${xp}</b></span>` + got.map(([i, k]) => `<span>${matIcon(i)}${MAT[i][0]} <b>+${k}</b></span>`).join('') : '기지에서 기술을 강화하고 다시 도전하세요';
  $('res').classList.toggle('on', true);
  resT = 3;
}

/* ───── 상태창과 임무 창 ───── */
let base = null,
  tab = 0, // 기지 창: 0 임무, 1 기술 강화, 2 레이드
  page = 0,
  pick = -1, // 레이드에서 고른 빌런
  note = '';
export function openPanel(k, b = null) {
  base = b;
  pick = -1;
  page = Math.max(0, partOf(Math.min(9, next())));
  note = '';
  G.panel = k;
  sfx('click', null, 0.8, 0.9);
  drawPanel();
}
export const closePanel = () => {
  G.panel = null;
  show('panel', false);
};
G.closePanel = closePanel;
export const panelTab = (d) => {
  if (G.panel !== 'base') return;
  if (pick >= 0) pick = -1;
  else tab = (tab + d + 3) % 3;
  note = '';
  sfx('hover');
};
export const panelPage = (d) => {
  if (G.panel !== 'base' || tab !== 2 || pick >= 0) return;
  page = (page + d + PART.length) % PART.length;
  note = '';
  sfx('hover');
};
const goal = () => (next() < 10 ? 1 : 0); // 임무 탭 첫 줄은 이야기다. 이야기를 마치면 날마다 바뀌는 임무만 남는다
export function panelKey(n) {
  if (G.panel === 'base') {
    if (tab === 1) {
      const name = n < 4 ? skillAt(n).ko : G.me.ch.skill;
      if (me().up[n] >= MAXUP) (note = `${name}은(는) 이미 최고 단계입니다`), sfx('deny');
      else if (upgrade(n)) (note = `${name} 강화 ${me().up[n]}단계`), sfx('level', null, 0.7, 1.3);
      else (note = '부족한 재료  ' + lack(n).map(([m, k]) => `${MAT[m][0]} ${k - me().mat[m]}개 (${MAT[m][2]})`).join('   ')), sfx('deny');
    } else if (tab === 2) {
      const [, a, b] = PART[page];
      note = '';
      if (pick < 0) {
        if (a + n >= b) return;
        if (opened(a + n) || a + n === next()) (pick = a + n), sfx('click');
        else (note = '앞선 간부를 쓰러뜨려야 다음 이름을 알 수 있습니다'), sfx('deny');
      } else if (!opened(pick)) (note = '임무 탭에서 단서 임무를 마쳐 문서를 맞추세요'), sfx('deny');
      else if (n === 0 || (n === 1 && net.live)) {
        const k = pick;
        closePanel();
        ask(n ? 'open' : 'now', k);
      }
    } else if (goal() && n === 0) {
      const c = lead();
      if (c) {
        closePanel();
        accept(base, 0, [c.k, c.s]);
      } else {
        tab = 2;
        pick = next();
      }
    } else if (n - goal() < 3) {
      closePanel();
      accept(base, n - goal());
    }
  } else if (STAT[n]) spend(n) ? sfx('xp', null, 1.6, 1.2) : (msg('남은 스탯 점수가 없습니다'), sfx('deny'));
}
const bag = () => `<ul class="bag">${MAT.map((m, i) => `<li${me().mat[i] ? '' : ' class="none"'}>${matIcon(i)}<b>${me().mat[i]}</b><small>${m[0]}</small></li>`).join('')}</ul>`;
function craftPage() {
  const h = me(),
    ic = skillIcons(G.me.ci);
  return `${[0, 1, 2, 3, 4]
    .map((i) => {
      const n = h.up[i],
        c = cost(i, n);
      return `<div class="up${n < MAXUP && !lack(i).length ? ' can' : ''}"><kbd>${key('Digit' + (i + 1))}</kbd><svg viewBox="0 0 24 24" aria-hidden="true">${ic[i]}</svg><span><b>${i < 4 ? skillAt(i).ko : G.me.ch.skill}</b><i class="pip" style="--n:${n}"></i><small>${n < MAXUP ? gain5(i) : '최고 단계'}</small></span><em>${c.map(([m, k]) => `<s${h.mat[m] < k ? ' class="no"' : ''}>${matIcon(m)}${h.mat[m]}/${k}</s>`).join('')}</em></div>`;
    })
    .join('')}${bag()}<p class="note">${note || '재료는 임무, 사건, 범죄자, 등불, 레이드에서 얻습니다'}</p>`;
}
const tint = (k) => `--b:#${BOSS[k].c.toString(16).padStart(6, '0')};--pic:var(--b${k})`,
  pips = (n) => `<i class="clue" aria-label="단서 ${n}/3">${[0, 1, 2].map((i) => `<s${i < n ? ' class="on"' : ''}></s>`).join('')}</i>`;
function raidPage() {
  if (pick >= 0) {
    const q = BOSS[pick],
      lv = raidLv(pick),
      n = opened(pick) ? 3 : me().clue[pick],
      say = n > 2 ? `<p>${q.text}</p><p>공격  ${q.atk.map((a) => a.ko).join(', ')}\n체력이 절반 아래로 내려가면  ${q.last.ko}</p><p>보상  ${matIcon(8)} ${MAT[8][0]}${lv >= 10 ? `  ${matIcon(9)} ${MAT[9][0]}` : ''}  ${q.fav.filter((m) => m < 8).map((m) => `${matIcon(m)} ${MAT[m][0]}`).join('  ')}</p>` : `<p>단서 ${pips(n)}   문서가 모두 맞춰지면 싸울 수 있습니다. 임무 탭에서 단서 임무를 맡으세요.</p>`;
    return `<section><div>${docHtml(pick, n)}</div><div><div class="boss" style="${tint(pick)}"><i></i><span><small>${q.sub}</small><b>${q.ko}</b><small>레벨 ${lv}${me().won[pick] ? `   격파 ${me().won[pick]}번` : ''}</small></span></div>${say}</div></section>${n ? `<ul class="facts">${CLUE[pick].q.slice(0, n).map((c) => `<li>${c[2]}</li>`).join('')}${n > 2 ? `<li><b>${CLUE[pick].lead}</b></li>` : ''}</ul>` : ''}${n < 3 ? '' : `<div><kbd>${key('Digit1')}</kbd><b>바로 시작</b><span>혼자 싸웁니다${net.live ? '' : '. 함께 하기 방에서는 최대 5명까지 모아 시작할 수 있습니다'}</span></div>${net.live ? `<div><kbd>${key('Digit2')}</kbd><b>함께할 사람 모으기</b><span>방 사람들이 ${key('KeyJ')} 키로 참가합니다. 최대 5명</span></div>` : ''}`}${note && `<p class="note">${note}</p>`}`;
  }
  const [t, a, b, ask1] = PART[page],
    now = next();
  return `<p><b>${page + 1}장  ${t}</b>   ${ask1}</p>${BOSS.slice(a, b)
    .map((q, i) => {
      const k = a + i,
        known = opened(k) || k <= now;
      return `<div class="foe${known ? '' : ' dark'}" style="${tint(k)}"><kbd>${key('Digit' + (i + 1))}</kbd><i></i><b>${known ? q.ko : '모르는 이름'}</b><span>${known ? q.sub : ''}</span><em>${me().won[k] ? '격파  ' : ''}${opened(k) ? `레벨 ${raidLv(k)}` : k === now ? `단서 ${pips(me().clue[k])}` : '잠김'}</em></div>`;
    })
    .join('')}<p class="note">${note || '단서 임무 세 개로 문서 한 장을 맞추면 레이드가 열립니다. 도시가 모두 부서지거나 참가자가 합쳐서 세 번 쓰러지면 실패합니다'}</p><p><kbd>${key('KeyW')}</kbd><kbd>${key('KeyS')}</kbd> 다른 장 보기 (${page + 1}/${PART.length})</p>`;
}
// 임무 탭의 첫 줄: 지금 쫓는 간부의 단서, 다 모았으면 레이드
function goalRow() {
  if (!goal()) return '';
  const c = lead(),
    k = next();
  return `<div class="goal" style="${tint(k)}"><kbd>${key('Digit1')}</kbd>${c ? `<b>${CLUE[c.k].q[c.s][1]}</b><span>${BOSS[k].ko}의 단서 ${pips(c.s)}<small>${played([c.k, c.s]) ? KIND.story.ko : `${KIND[CLUE[c.k].q[c.s][0]].ko}, 제한 ${clock(KIND[CLUE[c.k].q[c.s][0]].T)}`}</small></span>` : `<b>${BOSS[k].ko} 레이드</b><span>${CLUE[k].lead}</span>`}<em>${partOf(k) + 1}장</em></div>`;
}
function drawPanel() {
  let h;
  if (G.panel === 'base') {
    h = `<h2>${ZONES[base.zone].ko} 기지</h2><nav>${['임무', '기술 강화', '레이드'].map((t, i) => `<b${i === tab ? ' class="on"' : ''}>${t}</b>`).join('')}<i><kbd>${key('KeyA')}</kbd><kbd>${key('KeyD')}</kbd></i></nav>`;
    if (tab === 1) h += craftPage();
    else if (tab === 2) h += raidPage();
    else
      h += `<p>치안 ${Math.round(lawHere())}   줄 앞의 숫자 키로 임무를 고르세요</p>${goalRow()}${offers(base.zone)
      .map(
        (o, i) =>
          `<div><kbd>${key('Digit' + (i + 1 + goal()))}</kbd><b>${KIND[o.k].ko}</b><span>난이도 ${o.lv}, 제한 ${clock(KIND[o.k].T)}</span><em>경험치 ${o.xp}</em></div>`,
      )
      .join('')}`;
    h += `<p>${tab === 2 && pick >= 0 ? `<kbd>${key('KeyA')}</kbd> 목록으로   ` : ''}${key('KeyF')} 또는 Esc로 닫기</p>`; // 간부 한 명을 볼 때는 화면 높이가 빠듯해 한 줄에 적는다
  } else {
    const q = me();
    h = `<h2>${G.me.ch.name}  레벨 ${q.lv}</h2><p>경험치 ${q.lv >= MAXLV ? '최대' : `${q.xp} / ${need(q.lv)}`}   남은 스탯 점수 <b>${points()}</b></p>${STAT.map(
      ([n, d], i) =>
        `<div><kbd>${key('Digit' + (i + 1))}</kbd><b>${n}</b><span>${d}</span><em>${total(i)}${q.add[i] ? ` (+${q.add[i]})` : ''}</em></div>`,
    ).join(
      '',
    )}<p>체력 ${Math.ceil(S.hp)} / ${S.hpMax}   평타 피해 ${D.dmg.toFixed(1)}   스킬 배율 ${D.skill.toFixed(2)}\n재사용 대기 ${Math.round(D.cdr * 100)}%   잡기 거리 ${D.grab.toFixed(1)}m   힘겨루기 ${D.tug.toFixed(2)}배</p>${bag()}<p>줄 앞의 숫자 키로 점수 분배, ${key('Tab')} 또는 Esc로 닫기</p>`;
  }
  show('panel', true);
  once('panel', h, () => ($('panel').innerHTML = h));
}

// 맡은 일이 없을 때 오른쪽 위에 보이는 이야기의 목표
const aim = () => {
  const k = next(),
    c = lead();
  if (k > 9) return '';
  const b = homeBase(); // 노란 빛기둥이 선 기지(events.js). 임무의 거리 글과 같은 자리에 같은 모양으로 적는다
  return `${partOf(k) + 1}장  ${PART[partOf(k)][0]}\n${c ? `단서 ${c.s}/3   ${CLUE[k].q[c.s][1]}\n기지에서 임무를 받으세요` : `${BOSS[k].ko} 레이드가 열렸습니다\n기지에서 시작하세요`}${b ? `   ${Math.round(Math.hypot(b.x - S.p.x, b.z + 9.2 - S.p.z))}m` : ''}`;
};
/* ───── 새 칸의 첫 걸음: 이동, 뛰기, 모드 바꾸기, 벽 오르기, 줄타기(카르돈은 비행)를 하나씩 알려 주고, 실제로 해 보면 다음으로 넘어간다 ─────
   단계는 칸에 적힌다(stats.js 의 tut). 마지막 단계는 첫 임무를 맡을 때 끝나고, 그때까지 거리의 사건도 미뤄진다(events.js). 줄을 타 본 사람은 벽 오르기부터 본다 */
const caps = (...c) => c.map((k) => `<kbd>${key(k)}</kbd>`).join(''),
  air = () => (G.me.ch.fly ? '비행' : '스윙'),
  STEPS = [
    () => `${caps('KeyW', 'KeyA', 'KeyS', 'KeyD')} 움직이기   마우스로 둘러보기`,
    () => `${caps('Space')} 뛰기   땅에서 길게 누르면 힘을 모아 높이 뜁니다`,
    () => `${caps('KeyT')} 모드 바꾸기   ${air()}, 전투, 일반 순서로 바뀝니다`,
    () => `${S.fly ? `${caps('KeyC')} 땅에 내려서서   ` : ''}${caps('ShiftLeft')} 누른 채 건물로 달리면 벽을 타고 오릅니다`, // 떠 있는 카르돈은 내려서야 오른다
    () => (!S.swing ? `${caps('KeyT')} ${air()} 모드로 바꾸세요` : G.me.ch.fly ? `${caps('Space')} 뛰어오르면 추진기가 켜지고 보는 쪽으로 날아갑니다` : '건물 사이로 뛰어내려 왼쪽 버튼을 누르고 있으면 줄을 겁니다'),
    () => '노란 표시를 따라가면 기지입니다   기지에서 첫 임무를 받으세요',
  ];
let step = {}; // 누구의(h) 몇째 단계(k)인가, 그 단계에서 걸은 거리, 줄에 매달려(벽을 올라, 날아) 있은 시간, 들어올 때의 모드, 보인 시간
function firstSteps(dt) {
  const h = me(),
    k = h.tut,
    m = S.swing ? 0 : S.fight ? 1 : 2,
    up = S.wall?.up,
    on = k != null && G.mode === 'city' && S.mode === 'play' && !G.cine && !G.tale && !G.panel && !S.bound && !(S.down > 0) && RAID.st === 'off' && (k > 4 || !EV.some((e) => e.quest)); // 임무를 하는 동안에는 비켜 있다가 끝나면 이어진다
  if (on) {
    if (step.k !== k || step.h !== h) step = { h, k, d: 0, hang: 0, m, t: 0 };
    step.t += dt;
    step.hang = (k === 3 ? up : G.me.ch.fly ? S.fly : S.rope.on && !up) ? step.hang + dt : k === 3 ? step.hang : 0; // 벽을 오를 때 쥔 사슬은 줄타기로 치지 않는다
    if (S.ground) step.d += Math.hypot(S.v.x, S.v.z) * dt;
    const done = k === 0 ? step.d > 3 : k === 1 ? !S.ground && S.v.y > 3 : k === 2 ? m !== step.m : k === 3 ? step.hang > 0.5 && !up : k === 4 ? step.hang > 0.35 : EV.some((e) => e.quest), // 마지막(기지로 가기)은 임무를 맡으면 끝난다. 함께 하기의 참가자는 방장이 맡은 임무로도 끝난다
      to = k < 3 && step.hang > 0.35 && !G.me.ch.fly ? 3 : k + done; // 줄을 타 본 사람은 앞 단계를 건너뛴다(카르돈은 뛰기만 해도 떠오르니 건너뛰지 않는다)
    if (to !== k) {
      to > 5 ? delete h.tut : (h.tut = to);
      save();
      sfx('orb', null, 0.45, 1.25);
    }
  }
  const t = on && h.tut != null && !(h.tut === 5 && step.k === 5 && step.t > 14) ? STEPS[h.tut]() : ''; // 기지 안내는 잠깐만 띄운다. 그 뒤로는 빛기둥과 목표 글이 이끈다
  show('lead', t);
  once('lead', t, () => {
    $('lead').innerHTML = t;
    if (t && !CALM) $('lead').animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 320);
  });
}
/* ───── 매 프레임 ───── */
let slow = 0,
  tipT = 0,
  saveT = 0;
export function updateHud(dt) {
  const tag = G.mode === 'tag',
    hp = clamp(S.hp / S.hpMax, 0, 1),
    q = me(),
    e = S.tug && EV.find((x) => x.car);
  bar('hp', hp);
  bar('hpg', hp);
  once('beat', hp < 0.3 ? 0.5 : hp < 0.6 ? 0.85 : 1.25, (v) => $('core').style.setProperty('--beat', v + 's')); // 다칠수록 심장이 빨리 뛴다
  const wind = S.hold?.spin || 0; // 돌려 던지기로 모은 힘
  bar('bari', wind || (S.jc > 0.1 ? S.jc : S.energy / 100));
  once('full', wind >= 1, (v) => v && !CALM && $('bar').animate?.([{ filter: 'brightness(4)' }, { filter: 'none' }], 450)); // 한계에 닿은 순간 한 번
  once('chg', wind > 0 || S.jc > 0.1, (v) => $('bar').classList.toggle('charge', v));
  once('low', hp < 0.3, (v) => $('hpb').classList.toggle('low', v));
  txt('hpt', `${Math.ceil(S.hp)} / ${S.hpMax}`);
  bar('xp', q.lv >= MAXLV ? 1 : q.xp / need(q.lv));
  txt('lv', `${G.me.ch.name}  레벨 ${q.lv}${points() ? `   스탯 점수 ${points()} (${key('Tab')})` : ''}`);
  txt('spd', Math.round((watched()?.S || S).v.length() * 3.6));
  txt(
    'view',
    `${S.swing ? (G.me.ch.fly ? '비행' : '스윙') : S.fight ? '전투' : '일반'} 모드${tag ? '' : ` (${key('KeyT')})`}   ${cam.fp ? '1인칭' : '3인칭'} (${key('KeyV')})`,
  );
  once('mode', S.swing ? 0 : S.fight ? 1 : 2, () => !CALM && $('view').animate?.([{ transform: 'scale(1.3)', color: '#ffcf9a' }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.16,1,.3,1)' })); // 모드가 바뀌면(전투로 저절로 바뀔 때도) 이 표시가 한 번 커졌다 돌아온다
  const it = tagger(); // 술래에게는 고유 스킬 자리에 사슬 잡기를 보인다
  show('sk', !tag || it);
  once('skv', it ? -1 : G.me.ci, (i) => ($('skv').innerHTML = i < 0 ? icon(HOOK) : skillIcons(i)[4]));
  once('spec', S.bound ? seat().join('|') + TAG.near : '', (v) => {
    show('spec', v);
    document.body.classList.toggle('watch', !!v);
    if (v) $('spec').innerHTML = `<b></b><em></em><p><kbd>${key('KeyA')}</kbd><kbd>${key('KeyD')}</kbd> 볼 사람 바꾸기  <kbd>${key('KeyV')}</kbd> ${TAG.near ? '뒤에서' : '눈높이로'} 보기</p>`;
    if (v) [$('spec').children[0].textContent, $('spec').children[1].textContent] = seat(); // 이름은 다른 사람이 정한 글이라 글자로만 넣는다
  });
  const cd = it ? TAG.cd : S.cd;
  txt('skk', cd > 0 ? Math.ceil(cd) : key(it ? 'KeyF' : 'KeyG'));
  txt('skn', it ? '사슬 잡기' : G.me.ch.skill);
  cover('ski', clamp(cd / (it ? SNARE_CD : G.me.ch.cd), 0, 1));
  show('slots', S.fight && !tag);
  if (S.fight)
    SK[G.me.ci].forEach((_, i) => {
      const k = skillAt(i);
      txt('kn' + i, k.ko);
      txt('kc' + i, S.sk[i] > 0 ? Math.ceil(S.sk[i]) : key('Digit' + (i + 1)));
      cover('ki' + i, clamp(S.sk[i] / (k.cd * D.cdr), 0, 1));
    });
  // 레이드
  const rf = /fight|end/.test(RAID.st);
  show('boss', rf);
  if (rf) {
    const u = clamp(B.hp / B.max, 0, 1);
    once('bk', RAID.k, (k) => {
      $('bn').textContent = `${BOSS[k].ko}  레벨 ${RAID.lv}`;
      $('bs').textContent = BOSS[k].sub;
      $('boss').style.setProperty('--b', '#' + BOSS[k].c.toString(16).padStart(6, '0'));
    });
    bar('bh', u);
    bar('bg', u);
    bar('bwi', RAID.wreck / 100);
    once('bf', LIVES - RAID.falls, (n) => ($('bf').innerHTML = Array.from({ length: LIVES }, (_, i) => `<svg viewBox="0 0 24 24"${i < n ? '' : ' class="off"'}><path d="M12 21 3 12V6l4-3 5 4 5-4 4 3v6z"/></svg>`).join('')));
    once('bwn', RAID.wreck > 70, (v) => $('bw').classList.toggle('low', v));
    txt('bp', B.down > 0 ? '빈틈' : B.ph > 1 ? '폭주' : '');
    // 기믹: 지금 무엇을 하면 되는지 한 줄과 막대
    const g = gimText();
    show('gim', g);
    if (g) {
      txt('gimt', g[0]);
      show('gimb', g[1] != null);
      if (g[1] != null) bar('gimi', clamp(g[1], 0, 1));
    }
  }
  if (resT > 0 && (resT -= dt) <= 0) $('res').classList.toggle('on', false);
  // 딜량 미터기: 끝난 뒤에는 결과로 남는다
  show('dps', rf);
  if (rf && (dpsT -= dt) <= 0) {
    dpsT = 0.25;
    const L = board(),
      sum = L.reduce((a, r) => a + r.d, 0) || 1,
      end = RAID.st === 'end',
      hurt = L.reduce((a, r) => (r.h > a.h ? r : a), { h: 0 });
    txt('dpsh', end ? '전투 결과' : '딜량');
    txt('dpst', clock(MT.t));
    for (let i = 0; i < 5; i++) {
      const r = L[i];
      show('dp' + i, r);
      if (!r) continue;
      const e = $('dp' + i);
      once('dpc' + i, r.ci ?? 0, (c) => e.style.setProperty('--c', '#' + CHARS[c].col[4].toString(16).padStart(6, '0')));
      once('dpm' + i, r.id === net.id, (v) => e.classList.toggle('me', v));
      txt('dpn' + i, r.name || '참가자'); // 이름은 남이 정한 글이라 글자로만 넣는다
      txt('dpd' + i, big(r.d));
      txt('dpv' + i, `${big(r.d / Math.max(1, MT.t))}/초   ${Math.round((r.d / sum) * 100)}%`);
      bar('dpi' + i, r.d / (L[0].d || 1));
    }
    txt('dpsf', end ? `가장 많이 준 사람  ${L[0]?.name || '없음'}\n가장 많이 맞은 사람  ${hurt.h ? `${hurt.name || '참가자'} ${big(hurt.h)}` : '없음'}\n풀어낸 기믹 ${M.g}번, 놓친 기믹 ${M.f}번` : '');
  }
  show('tug', e);
  if (e) bar('grip', clamp(e.grip / 100, 0, 1));
  // 피격과 저체력, 어두워짐
  const gun = G.me.ch.fly && !tag && (S.swing || S.fight) && !S.bound;
  once('gun', gun, (v) => document.body.classList.toggle('gun', v)); // 화기를 쓰는 영웅의 조준점
  // 추진기의 열: 조준점 왼쪽의 가는 호. 과열되면 남은 초를 함께 보인다
  const heat = G.me.ch.fly && !S.bound && S.heat > 0.01;
  show('heat', heat);
  if (heat) {
    once('heatv', (S.heat * 90).toFixed(1), (v) => $('heat').style.setProperty('--h', v + 'deg'));
    once('heatw', S.hot > 0 ? 2 : S.heat > 0.75 ? 1 : 0, (v) => ($('heat').className = ['', 'near', 'out'][v]));
    txt('heatt', S.hot > 0 ? `과열 ${Math.ceil(S.hot)}` : '');
  }
  if (gun) once('mcd', S.mcd > 0, (v) => document.body.classList.toggle('reload', v));
  once('fight', S.fight ? 1 : gun ? 2 : 0, (v) => (tipT = v ? 4 + v : 0)); // 조작 안내는 모드를 바꾼 뒤 잠깐만
  tipT -= dt;
  firstSteps(dt);
  G.red = Math.max(0, (G.red || 0) - dt * 1.3);
  see('red', Math.max(G.red, hp < 0.3 ? (1 - hp / 0.3) * 0.5 + 0.2 + (CALM ? 0 : sin(G.clock * 5) * 0.08) : 0) * (1 - clamp(G.dark || 0, 0, 1))); // 화면이 검어지면 붉은 테두리도 함께 꺼진다
  see('hurt', G.red);
  once('hy', Math.round((-(S.hurtYaw || 0) * 180) / Math.PI), (v) => ($('hurt').style.transform = `rotate(${v}deg)`));
  see('fade', clamp(G.dark || 0, 0, 1));
  if (G.panel) drawPanel();
  q.play += dt;
  if ((saveT += dt) > 60) {
    saveT = 0;
    save();
  }
  if ((slow -= dt) > 0) return;
  slow = 0.2;
  const L = lawHere();
  txt('time', label());
  show('law', !tag);
  txt('law', `${ZONES[zoneAt(S.p.x, S.p.z)].ko} 치안 ${Math.round(L)}${L < 45 ? '  시민들이 화가 났습니다' : L > 80 ? '  시민들이 응원합니다' : ''}`);
  once('bad', L < 45, (v) => $('law').classList.toggle('bad', v));
  const near = !tag && !G.panel && atBase(),
    re = !near && !G.panel && canRetry(), // 방금 실패한 이야기 임무(mission.js)
    loud = re && re.t > 5, // 처음 20초만 크게 알린다. 남은 5초는 목표 글 끝에 작게 남는다: 다른 사건을 쫓는 동안 안내 줄을 붙들고 있지 않게
    story = !tag && EV.find((x) => x.k === 'story'),
    g = story && gauge(story); // 들킬 위험처럼 눈으로 좇아야 하는 수치는 막대로도 보인다
  show('gauge', g);
  if (g) {
    bar('gaugei', clamp(g[0], 0, 1));
    once('gaugew', g[1] ? g[0] > 0.7 : g[0] < 0.3, (v) => $('gauge').classList.toggle('low', v));
  }
  txt(
    'track',
    tag
      ? ''
      : (lobbyText(key('KeyJ')) ||
        EV.map((x) => {
          if (x.k === 'story') return `이야기  ${evName(x)}\n${goalText(x)}`;
          const n = foes.filter((f) => f.ev === x.id && alive(f)).length,
            how = x.pts?.length ? `지점 ${x.n}/${x.pts.length}` : n ? `적 ${n}명` : x.car ? '사슬로 차를 잡으세요' : '';
          return `${x.cl ? '단서' : x.quest ? '임무' : '사건'}  ${evName(x)}\n${Math.round(Math.hypot(x.p.x - S.p.x, x.p.z - S.p.z))}m   ${clock(x.T - x.t)}   ${how}`;
        }).join('\n') ||
        (RAID.st === 'off' ? aim() : '')) + (re && !loud ? `\n${key('KeyF')}  실패한 임무 다시 하기   ${Math.ceil(re.t)}초` : ''),
  );
  once('hintb', !!loud && !G.chat, (v) => $('hint').classList.toggle('big', v));
  if (re?.tell) {
    re.tell = 0;
    alarm(`${evName(re)} 실패  ${key('KeyF')} 키로 이 대목부터 다시 합니다`, 0xff4a3a);
  }
  txt(
    'hint',
    G.chat
      ? 'Enter 키로 건너뛰기'
      : near
      ? `${key('KeyF')}  기지 이용: 임무, 기술 강화, 레이드`
      : loud
      ? `${key('KeyF')}  실패한 임무를 이 대목부터 다시 하기   ${Math.ceil(re.t)}초`
      : it && !(TAG.cd > 0) && snareAt() !== null
        ? `${key('KeyF')}  사슬로 잡기`
        : tipT > 0 && !G.panel && !S.hold && !S.wall
          ? S.tug
            ? ''
            : gun && S.swing
              ? `왼쪽 버튼 기관포   오른쪽 버튼 유도탄   ${key('Space')} 상승   ${key('KeyC')} 하강   ${key('ShiftLeft')} 가속`
              : `왼쪽 버튼 ${gun ? '기관포' : '연속 공격'}   오른쪽 버튼 ${jackCar() ? '사슬로 차 잡기' : '사슬 잡기'}   ${key('KeyQ')} 회피`
          : S.hold && S.hold.t < 6 && !G.panel
            ? `오른쪽 버튼을 누르는 만큼 돌려 멀리 던지기   ${S.swing ? '왼쪽 버튼 왼손 줄' : `${key('KeyT')} 잡은 채 모드 전환`}`
            : !S.ride && S.ground && !tag && canRide() && nearBike()
              ? `${key('KeyF')}  오토바이 타기`
              : S.wall
                ? `${key('Space')}  벽 차고 튀어 ${S.wall.up ? '나가기' : '오르기'}`
                : '',
  );
}
