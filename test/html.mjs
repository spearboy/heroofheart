// 배포 HTML 안의 코드를 그대로 실행해 본다
process.env.HTML ||= '1'; // HTML=web 이면 에셋을 따로 받는 배포본(htmlweb.mjs)
const { G } = await import('./env.mjs');
G.pause(true);
for (let c = 0; c < 5; c++) {
  G.setChar(c);
  G.start();
  let n = 0;
  G.me.root.traverse((o) => o.isSkinnedMesh && n++);
  if (!n) throw new Error(`영웅 ${c}: 새 모델 대신 예전 모델이 쓰였다`);
  for (let i = 0; i < 120; i++) G.frame(1 / 60);
  if (!Number.isFinite(G.S.p.y) || G.S.p.y < 0) throw new Error('캐릭터 ' + c + ' 위치 이상 ' + G.S.p.y);
}
console.log('통과 배포본 실행, ' + (process.env.HTML === 'web' ? '에셋 분리' : '파일 하나') + ', 시민', G.crowd.length, '차', G.cars.length);
process.exit();
