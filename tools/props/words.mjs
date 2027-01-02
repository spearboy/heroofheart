// 물건에 새기는 글씨의 윤곽을 게임 글자(src/letters.js)에서 뽑는다:  node tools/props/words.mjs → words.json
import fs from 'fs';
import { line } from '../../src/letters.js';
const W = '우편 속보 하트일보 정지 하트로 공중전화 지하철 버스 폐쇄 타는곳 전화 위험 수거 요금 비상구 달무리역 석간 기름 빙하호 고압 412 413 414'.split(' ');
fs.writeFileSync(new URL('words.json', import.meta.url), JSON.stringify(Object.fromEntries(W.map((w) => [w, line(w)]))));
