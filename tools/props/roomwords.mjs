// 실내 무대에 쓰는 글씨의 윤곽을 게임 글자(src/letters.js)에서 뽑는다:  node tools/props/roomwords.mjs → roomwords.json
import fs from 'fs';
import { line } from '../../src/letters.js';
const W = '네온하르트 천문대|얼음|취급주의|달무리|서커스|달무리 서커스|공중그네|하늘을 나는 두 사람|오늘 밤 아홉 시|초대권|하트일보|속보|참사|이백 명|천막 불타다|도시가 울다|산소|진정제|심장약|경찰|청장|경찰청장|표창장|도시 지도|사건|미해결|기밀|그날 밤|누가|왜|얼음 상자|볼가|모르텐|바르곤|벨라도르|그라흐|로젤린|아자르|카이론|오르비아|네크로스|형사|강력계|413|12|3|6|9|12 월|달|월|열쇠|석유|소금|기름'.split('|');
fs.writeFileSync(new URL('roomwords.json', import.meta.url), JSON.stringify(Object.fromEntries(W.map((w) => [w, line(w)]))));
