import{G,E,key}from'./env.mjs';const S=G.S,N=G.netTest;G.pause(true);const ok=(n,c)=>{console.log(c?'통과':'실패',n);if(!c)process.exitCode=1},run=n=>{for(let i=0;i<n;i++)G.frame(1/60)};
G.setChar(0);G.start();run(2);ok('지역 표시: '+E('zone').children[1].textContent,E('zone').classList.s.has('on'));
ok('구 이름 16개',new Set(G.ZONES.map(z=>z.ko)).size===16);
// 차지 상태가 남지 않는지
run(20);key('Space');run(40);ok('차지 중 게이지 '+S.jc.toFixed(2),S.jc>.5);key('KeyR');ok('다시 시작하면 차지 해제',S.jc===0&&!S.jcOn);key('Space',false);run(30);
key('Space');run(40);G.toMenu();key('Space',false);ok('메뉴로 나가면 도약 안 함',S.v.y<5&&!S.jcOn);G.start();run(20);
// 공중에서 스페이스: 스윙 점프는 그대로
S.p.set(22,36,-22);S.prev.copy(S.p);S.v.set(0,0,18);S.ground=false;run(3);G.grab(0);ok('스윙 시작',S.rope.on);run(15);key('Space');ok('스윙 중 점프: 줄을 놓고 앞으로 가속하거나 튀어 오름',!S.rope.on&&(S.zip>0&&Math.hypot(S.v.x,S.v.z)>=28||S.v.y>=10));key('Space',false);
// 멀티: 다른 캐릭터 4명의 차지와 줄
const b=N.pack();for(let f=0;f<90;f++){if(f%3===0)for(let i=1;i<5;i++)N.gotState(i,{...b,id:i,c:i,n:'시험'+i,p:[20+i*4,33,-9],v:[0,0,0],jc:.8});G.frame(1/60)}
ok('다른 참가자 차지 전달',G.net.players.size===4&&[...G.net.players.values()].every(q=>Math.abs(q.R.S.jc-.8)<.01));
N.gotState(1,{...b,id:1,c:1,n:'x',jc:'x'});N.gotState(1,{...b,id:1,c:1,n:'x',jc:1e9});run(5);ok('잘못된 차지 값 무시',[...G.net.players.values()].every(q=>q.R.S.jc>=0&&q.R.S.jc<=1));for(let i=1;i<5;i++)N.drop(i);
// 프레임 안에서 오류가 나도 다음 프레임이 이어진다
{const loop=globalThis.__raf,v=S.v,ce=console.error;let threw=0,logged=0;console.error=()=>logged++;G.pause(false);S.v=null;globalThis.__raf=null;try{loop(performance.now()+16)}catch{threw=1}S.v=v;console.error=ce;ok('오류가 나도 게임이 멈추지 않고 화면에 알림: '+E('msg').textContent.slice(0,40),!threw&&globalThis.__raf===loop&&logged===1&&/오류가 났습니다/.test(E('msg').textContent));loop(performance.now()+32);G.pause(true);run(5)}
const t=[];for(let i=0;i<900;i++){const a=performance.now();G.frame(1/60);t.push(performance.now()-a)}t.sort((x,y)=>x-y);console.log('프레임 계산 중앙값',t[450].toFixed(2),'ms / 99%',t[890].toFixed(2),'ms');
let bad=0;for(let c=0;c<5;c++){G.setChar(c);bad+=G.selfTest(9000).bad.length}ok('다섯 명 물리',!bad);process.exit()
