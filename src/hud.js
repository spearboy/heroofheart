import { $, CALM, G, S, cam, clamp, sin } from './core.js';
import { D, MAXLV, STAT, me, need, points, save, spend, total } from './stats.js';
import { EV, KIND, accept, atBase, jackCar, lawHere, offers } from './events.js';
import { ZONES, zoneAt } from './city.js';
import { SK } from './combat.js';
import { alive, foes } from './foes.js';
import { label } from './time.js';
import { keyName as key } from './input.js';
import { SNARE_CD, TAG, seat, snareAt, tagger, watched } from './tag.js';
import { MAT, MAXUP, cost, gain5, lack, matIcon, skillAt, upgrade } from './craft.js';
import { B, LIVES, RAID, ask, lobbyText, raidLv } from './raid.js';
import { BOSS } from './boss.js';
import { HOOK, icon, skillIcons } from './ui.js';
import { net } from './net.js';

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
const clock = (s) => `${(s / 60) | 0}:${String(Math.max(0, s | 0) % 60).padStart(2, '0')}`;

/* ───── 상태창과 임무 창 ───── */
let base = null,
  tab = 0, // 기지 창: 0 임무, 1 기술 강화, 2 레이드
  page = 0,
  pick = -1, // 레이드에서 고른 빌런
  note = '';
export function openPanel(k, b = null) {
  base = b;
  pick = -1;
  note = '';
  G.panel = k;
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
};
export const panelPage = () => G.panel === 'base' && tab === 2 && pick < 0 && (page ^= 1);
export function panelKey(n) {
  if (G.panel === 'base') {
    if (tab === 1) {
      const name = n < 4 ? skillAt(n).ko : G.me.ch.skill;
      if (me().up[n] >= MAXUP) note = `${name}은(는) 이미 최고 단계입니다`;
      else if (upgrade(n)) note = `${name} 강화 ${me().up[n]}단계`;
      else note = '부족한 재료  ' + lack(n).map(([m, k]) => `${MAT[m][0]} ${k - me().mat[m]}개 (${MAT[m][2]})`).join('   ');
    } else if (tab === 2) {
      if (pick < 0) pick = page * 5 + n;
      else if (n === 0 || (n === 1 && net.live)) {
        const k = pick;
        closePanel();
        ask(n ? 'open' : 'now', k);
      }
    } else if (n < 3) {
      closePanel();
      accept(base, n);
    }
  } else if (STAT[n] && !spend(n)) msg('남은 스탯 점수가 없습니다');
}
const bag = () => `<ul class="bag">${MAT.map((m, i) => `<li${me().mat[i] ? '' : ' class="none"'}>${matIcon(i)}<b>${me().mat[i]}</b><small>${m[0]}</small></li>`).join('')}</ul>`;
function craftPage() {
  const h = me(),
    ic = skillIcons(G.me.ci);
  return `${[0, 1, 2, 3, 4]
    .map((i) => {
      const n = h.up[i],
        c = cost(i, n);
      return `<div class="up${n < MAXUP && !lack(i).length ? ' can' : ''}"><kbd>${key('Digit' + (i + 1))}</kbd><svg viewBox="0 0 24 24" aria-hidden="true">${ic[i]}</svg><span><b>${i < 4 ? skillAt(i).ko : G.me.ch.skill}</b><i class="pip" style="--n:${n}"></i><small>${n < MAXUP ? gain5(i) : '최고 단계'}</small></span><em>${c.map(([m, k]) => `<s${h.mat[m] < k ? ' class="no"' : ''}>${matIcon(m)}${k}</s>`).join('')}</em></div>`;
    })
    .join('')}${bag()}<p class="note">${note || '재료는 임무, 사건, 범죄자, 등불, 레이드에서 얻습니다'}</p>`;
}
function raidPage() {
  if (pick >= 0) {
    const q = BOSS[pick],
      lv = raidLv(pick);
    return `<div class="boss" style="--b:#${q.c.toString(16).padStart(6, '0')};--pic:var(--b${pick})"><i></i><span><small>${q.sub}</small><b>${q.ko}</b><small>레벨 ${lv}   격파 ${me().won[pick]}번</small></span></div><p>${q.text}</p><p>공격  ${q.atk.map((a) => a.ko).join(', ')}\n체력이 절반 아래로 내려가면  ${q.last.ko}</p><p>보상  ${matIcon(8)} ${MAT[8][0]}${lv >= 10 ? `  ${matIcon(9)} ${MAT[9][0]}` : ''}  ${q.fav.filter((m) => m < 8).map((m) => `${matIcon(m)} ${MAT[m][0]}`).join('  ')}</p><div><kbd>${key('Digit1')}</kbd><b>바로 시작</b><span>혼자 싸웁니다</span></div>${net.live ? `<div><kbd>${key('Digit2')}</kbd><b>함께할 사람 모으기</b><span>방 사람들이 ${key('KeyJ')} 키로 참가합니다. 최대 5명</span></div>` : '<p>함께 하기 방에서는 최대 5명까지 모아 시작할 수 있습니다</p>'}<p><kbd>${key('KeyA')}</kbd> 목록으로</p>`;
  }
  return `<p>대교가 무너진 밤, 장부에 서명한 열 명입니다. 도시가 모두 부서지거나 참가자가 합쳐서 세 번 쓰러지면 실패합니다</p>${BOSS.slice(page * 5, page * 5 + 5)
    .map((q, i) => `<div class="foe" style="--b:#${q.c.toString(16).padStart(6, '0')};--pic:var(--b${page * 5 + i})"><kbd>${key('Digit' + (i + 1))}</kbd><i></i><b>${q.ko}</b><span>${q.sub}</span><em>${me().won[page * 5 + i] ? '격파  ' : ''}레벨 ${raidLv(page * 5 + i)}</em></div>`)
    .join('')}<p><kbd>${key('KeyW')}</kbd><kbd>${key('KeyS')}</kbd> ${page ? '앞' : '다음'} 다섯 명 (${page + 1}/2)</p>`;
}
function drawPanel() {
  let h;
  if (G.panel === 'base') {
    h = `<h2>${ZONES[base.zone].ko} 기지</h2><nav>${['임무', '기술 강화', '레이드'].map((t, i) => `<b${i === tab ? ' class="on"' : ''}>${t}</b>`).join('')}<i><kbd>${key('KeyA')}</kbd><kbd>${key('KeyD')}</kbd></i></nav>`;
    if (tab === 1) h += craftPage();
    else if (tab === 2) h += raidPage();
    else
      h += `<p>치안 ${Math.round(lawHere())}   왼쪽 키로 임무를 고르세요</p>${offers(base.zone)
      .map(
        (o, i) =>
          `<div><kbd>${key('Digit' + (i + 1))}</kbd><b>${KIND[o.k].ko}</b><span>난이도 ${o.lv}, 제한 ${clock(KIND[o.k].T)}</span><em>경험치 ${o.xp}</em></div>`,
      )
      .join('')}`;
    h += `<p>${key('KeyF')} 또는 Esc로 닫기</p>`;
  } else {
    const q = me();
    h = `<h2>${G.me.ch.name}  레벨 ${q.lv}</h2><p>경험치 ${q.lv >= MAXLV ? '최대' : `${q.xp} / ${need(q.lv)}`}   남은 스탯 점수 <b>${points()}</b></p>${STAT.map(
      ([n, d], i) =>
        `<div><kbd>${key('Digit' + (i + 1))}</kbd><b>${n}</b><span>${d}</span><em>${total(i)}${q.add[i] ? ` (+${q.add[i]})` : ''}</em></div>`,
    ).join(
      '',
    )}<p>체력 ${Math.ceil(S.hp)} / ${S.hpMax}   평타 피해 ${D.dmg.toFixed(1)}   스킬 배율 ${D.skill.toFixed(2)}\n재사용 대기 ${Math.round(D.cdr * 100)}%   잡기 거리 ${D.grab.toFixed(1)}m   힘겨루기 ${D.tug.toFixed(2)}배</p>${bag()}<p>왼쪽 키로 점수 분배, ${key('Tab')} 또는 Esc로 닫기</p>`;
  }
  show('panel', true);
  once('panel', h, () => ($('panel').innerHTML = h));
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
  once('beat', hp < 0.3 ? 0.5 : hp < 0.6 ? 0.85 : 1.25, (v) => $('core').style.setProperty?.('--beat', v + 's')); // 다칠수록 심장이 빨리 뛴다
  bar('bari', S.jc > 0.1 ? S.jc : S.energy / 100);
  once('chg', S.jc > 0.1, (v) => $('bar').classList.toggle('charge', v));
  once('low', hp < 0.3, (v) => $('hpb').classList.toggle('low', v));
  txt('hpt', `${Math.ceil(S.hp)} / ${S.hpMax}`);
  bar('xp', q.lv >= MAXLV ? 1 : q.xp / need(q.lv));
  txt('lv', `${G.me.ch.name}  레벨 ${q.lv}${points() ? `   스탯 점수 ${points()} (${key('Tab')})` : ''}`);
  txt('spd', Math.round((watched()?.S || S).v.length() * 3.6));
  txt(
    'view',
    `${S.swing ? (G.me.ch.fly ? '비행' : '스윙') : S.fight ? '전투' : '일반'} 모드${tag ? '' : ` (${key('KeyT')})`}   ${cam.fp ? '1인칭' : '3인칭'} (${key('KeyV')})`,
  );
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
      $('boss').style.setProperty?.('--b', '#' + BOSS[k].c.toString(16).padStart(6, '0'));
    });
    bar('bh', u);
    bar('bg', u);
    bar('bwi', RAID.wreck / 100);
    once('bf', LIVES - RAID.falls, (n) => ($('bf').innerHTML = Array.from({ length: LIVES }, (_, i) => `<svg viewBox="0 0 24 24"${i < n ? '' : ' class="off"'}><path d="M12 21 3 12V6l4-3 5 4 5-4 4 3v6z"/></svg>`).join('')));
    once('bwn', RAID.wreck > 70, (v) => $('bw').classList.toggle('low', v));
    txt('bp', B.down > 0 ? '빈틈' : B.ph > 1 ? '폭주' : '');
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
    once('heatv', (S.heat * 90).toFixed(1), (v) => $('heat').style.setProperty?.('--h', v + 'deg'));
    once('heatw', S.hot > 0 ? 2 : S.heat > 0.75 ? 1 : 0, (v) => ($('heat').className = ['', 'near', 'out'][v]));
    txt('heatt', S.hot > 0 ? `과열 ${Math.ceil(S.hot)}` : '');
  }
  if (gun) once('mcd', S.mcd > 0, (v) => document.body.classList.toggle('reload', v));
  once('fight', S.fight ? 1 : gun ? 2 : 0, (v) => (tipT = v ? 4 + v : 0)); // 조작 안내는 모드를 바꾼 뒤 잠깐만
  tipT -= dt;
  G.red = Math.max(0, (G.red || 0) - dt * 1.3);
  see('red', Math.max(G.red, hp < 0.3 ? (1 - hp / 0.3) * 0.5 + 0.2 + (CALM ? 0 : sin(G.clock * 5) * 0.08) : 0));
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
  txt(
    'track',
    tag
      ? ''
      : lobbyText(key('KeyJ')) ||
        EV.map((x) => {
          const n = foes.filter((f) => f.ev === x.id && alive(f)).length,
            how = x.pts?.length ? `지점 ${x.n}/${x.pts.length}` : n ? `적 ${n}명` : x.car ? '사슬로 차를 잡으세요' : '';
          return `${x.quest ? '임무' : '사건'}  ${KIND[x.k].ko}\n${Math.round(Math.hypot(x.p.x - S.p.x, x.p.z - S.p.z))}m   ${clock(x.T - x.t)}   ${how}`;
        }).join('\n'),
  );
  const near = !tag && !G.panel && atBase();
  txt(
    'hint',
    near
      ? `${key('KeyF')}  기지 이용: 임무, 기술 강화, 레이드`
      : it && !(TAG.cd > 0) && snareAt() !== null
        ? `${key('KeyF')}  사슬로 잡기`
        : tipT > 0 && !G.panel && !S.hold
          ? S.tug
            ? ''
            : gun && S.swing
              ? `왼쪽 버튼 기관포   오른쪽 버튼 유도탄   ${key('Space')} 상승   ${key('KeyC')} 하강   ${key('ShiftLeft')} 가속`
              : `왼쪽 버튼 ${gun ? '기관포' : '연속 공격'}   오른쪽 버튼 ${jackCar() ? '사슬로 차 잡기' : '사슬 잡기'}   ${key('KeyQ')} 회피`
          : S.hold && S.hold.t < 6 && !G.panel
            ? `오른쪽 버튼 돌려 던지기   ${S.swing ? '왼쪽 버튼 왼손 줄' : `${key('KeyT')} 잡은 채 모드 전환`}`
            : S.wall
              ? `${key('Space')}  벽 차고 튀어 오르기`
              : '',
  );
}
