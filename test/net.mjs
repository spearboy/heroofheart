// 방장과 참가자를 두 프로세스로 띄워 같은 세계를 보는지, 이상한 메시지를 견디는지, 술래잡기 한 판이 끝나는지 확인
import{fork}from'child_process';import{fileURLToPath}from'url';
const ME=fileURLToPath(import.meta.url),role=process.argv[2],wait=ms=>new Promise(r=>setTimeout(r,ms));
let bad=0;const ok=(n,c)=>{console.log(c?'통과':'실패',n);if(!c)process.exitCode=1,bad++};
if(!role){const a=fork(ME,['host']),b=fork(ME,['guest']),c=fork(ME,['tag']),d=fork(ME,['bind']);let ends=0;
  a.on('message',m=>b.connected&&b.send(m));b.on('message',m=>a.connected&&a.send(m));
  const t=setTimeout(()=>{console.log('실패 시간 초과');[a,b,c,d].forEach(x=>x.kill());process.exit(1)},180000);
  [a,b,c,d].forEach(x=>x.on('exit',k=>{if(k)process.exitCode=1;if(++ends===4)clearTimeout(t)}));
}else{
const{G}=await import('./env.mjs');const{S,net,mods:{events:EV,foes:FO,cityMod,carsMod,tag,time,stats}}=G;G.pause(true);const run=n=>{for(let i=0;i<n;i++)G.frame(1/60)},foes=FO.foes;
const conn={open:true,send:m=>process.send(JSON.parse(JSON.stringify(m)))};
if(role==='host'){
  G.start();net.host=net.live=true;let g=false,hits=0,tugs=0;
  process.on('message',m=>{if(m.t==='ready'){net.conns.set(1,conn);conn.send({t:'hi',id:1,orbs:[],w:net.world(),tag:null});g=true;return}if(m.t==='done'){setTimeout(()=>process.exit(),50);return}if(m.t==='step')return next(m.n);if(m.t==='hit')hits++;if(m.t==='tug')tugs++;net.fromGuest(1,m)});
  time.T.h=100.5;time.T.wx='rain';time.T.until=105;EV.law[3]=21;let e;
  const next=n=>{if(n===1){const p=S.p.clone().setY(.12);p.x+=20;e=EV.begin('terror',p,2,1,true,[0,1]);EV.begin('jack',p,3,1)}
    if(n===2)console.log('  방장: 적 체력 합',foes.filter(f=>f.st!=='off').reduce((a,f)=>a+f.hp,0).toFixed(0));
    if(n===3){ok(`참가자 타격이 방장에 전달 ${hits}회`,hits>0&&e.st&&foes.some(f=>f.hp<f.max));ok(`참가자 힘겨루기 전달 ${tugs}회`,tugs>0);ok('방장에게 참가자 동작 전달',net.players.get(1)?.R.S.wall===null&&net.players.get(1).R.S.fight)}
    if(n===4){const id=e.id;setInterval(()=>{for(const f of foes)if(FO.alive(f)&&f.ev===id)FO.harm(f,9999,1,2,0,1,0)},150);for(const f of foes)if(FO.alive(f))FO.harm(f,9999,1,2,0,1,0)}}
  while(1){if(g)run(3);await wait(20)}
}else if(role==='guest'){
  G.start();net.up=conn;let xp=0,ended=0,sizes=[];process.on('message',m=>{if(m.t==='w')sizes.push(JSON.stringify(m).length);if(m.t==='xp')xp++;if(m.t==='ev'&&m.w==='end'&&m.ok)ended++;net.fromHost(m,'AAAAAA')});process.send({t:'ready'});
  const pump=async(c,ms=6000)=>{for(const e=Date.now()+ms;Date.now()<e;){run(2);if(c())return true;await wait(15)}return false};
  ok('시간, 날씨, 치안 동기화',await pump(()=>Math.abs(time.T.h-100.5)<.2&&time.T.wx==='rain'&&EV.law[3]===21));process.send({t:'step',n:1});
  ok('사건과 적, 탈취 차량 재현',await pump(()=>EV.EV.length===2&&foes.filter(f=>f.st!=='off').length>=3&&carsMod.evCar().ev));
  ok('단서 임무라는 것도 전달',EV.EV.find(e=>e.k==='terror')?.cl?.join()==='0,1'&&stats.me().clue[0]===0);
  const c=carsMod.evCar();await pump(()=>false,600);const t=c.b.translation();ok(`차량 위치 오차 ${Math.hypot(t.x-c.net[0],t.z-c.net[1]).toFixed(1)}m`,Math.hypot(t.x-c.net[0],t.z-c.net[1])<6);
  S.swing=false;S.fight=true;const f=foes.find(FO.alive);S.p.copy(f.tp).setY(.98);S.p.x+=1.5;S.prev.copy(S.p);S.iv=1e9;await pump(()=>false,400);S.p.copy(f.tp).setY(.98);S.p.x+=1.2;
  FO.strike(S.p,{x:-1,z:0},4,7,12,{kb:3,up:3,down:1});S.tug=1;EV.yank();S.tug=0;
  ok('맞은 적이 이 화면에서도 쓰러짐',await pump(()=>foes.some(q=>q.st==='doll'),2500));await pump(()=>false,500);process.send({t:'step',n:3});
  ok('쓰러졌다가 방장 위치로 복귀',await pump(()=>foes.every(q=>q.st!=='doll'&&q.st!=='getup')&&foes.filter(FO.alive).every(q=>q.p.distanceTo(q.tp)<1.5),11000));
  process.send({t:'step',n:4});ok('소탕 결과와 경험치 전달',await pump(()=>ended>0&&xp>0&&EV.EV.length===1));ok('함께한 사람도 단서 조각을 얻음',stats.me().clue[0]===1);ok('죽은 적이 되살아나지 않음',await pump(()=>foes.every(q=>q.st==='off'),11000)&&!(await pump(()=>foes.some(q=>q.st!=='off'),900)));
  ok(`세계 묶음 최대 ${Math.max(...sizes)}바이트`,Math.max(...sizes)<4000);process.send({t:'done'});process.removeAllListeners('message');
  // 이상한 메시지
  const J=[null,undefined,NaN,-1,1e99,'x','__proto__','constructor',{},{toString:1,valueOf:1},[],[1,2,3],[NaN,0,0],Array(5000).fill(9),[[]],[[1,'terror',0,1,0,1,1,0,0,[],1,[0,0,0],0]],{t:'w'},true,0,1.5,99],pick=()=>J[Math.random()*J.length|0];
  const base=N=>({...G.netTest.pack(),id:N,c:N}),T=['s','w','hi','hx','hit','tug','q','ev','hurt','sh','fx','mo','boom','xp','stop','tag','tagx','bye','o','c'],K=['h','x','u','l','e','f','c','i','d','k','w','s','a','z','p','v','m','lv','r','q','g','y','n','wh','at','ca','hk','hp','md','down','jc','it','zone','out','t2','head','over','win','orbs','tag','kt','sc','hd','th','T','b','j'];
  let err=null;const xp0=stats.me().lv;for(let i=0;i<3000&&!err;i++){const t=T[i%T.length],m=t==='s'?base(1+i%4):t==='w'?net.world():{t};m.t=t;if(t==='w'&&i%2)m.f=[[i%32,(i*7919)%(1<<20),5,9,1,.1,1,0,0,0,1,1]];if(t==='hi')m.id=2,m.orbs=[];if(t==='tag')Object.assign(m,{zone:i%16,it:i%5,out:[],t2:9});for(let j=0;j<1+i%4;j++)m[K[Math.random()*K.length|0]]=pick();m.t=t;try{net.fromHost(m);if(i%3===0)net.fromHost(pick());net.up=null;net.host=true;net.fromGuest(1+i%4,{...m});net.host=false;net.up=conn;if(i%60===0)run(1)}catch(e){err=e;console.log(JSON.stringify(m).slice(0,300))}}
  if(err)console.log(err.stack);ok('이상한 메시지 3000개',!err);run(30);
  ok('이상한 메시지 뒤에도 값이 정상',[S.p.x,S.p.y,S.p.z,S.hp,time.T.h,...EV.law,...[...net.players.values()].flatMap(q=>q.R.S.p.toArray())].every(Number.isFinite));process.exit();
}else if(role==='bind'){
  const HH=.98,T=tag.TAG;G.start();tag.startTag();run(3);
  { // 속박과 관전: 공중에서 잡히면 묶인 채 떨어지고, 보는 사람을 바꿀 수 있고, 새 판이 시작되면 풀린다
    const P0=S.p;T.it=1;T.head=0;T.t=170;G.setView(true);for(const q of T.bots)q.p.set(q.p.x,q.p.y,q.p.z);S.p.copy(T.bots[0].p).setY(31);S.prev.copy(S.p);S.ground=false;S.air=1;T.bots[0].p.copy(S.p);const x=S.p.x,z=S.p.z;for(let i=0;i<40&&!S.bound;i++)run(1);
    const y=S.p.y;ok('잡히면 줄에 묶임',!!S.bound&&T.out.has(0)&&!S.rope.on&&!G.cam.fp&&T.eye===0);run(150);
    ok(`공중에서 잡히면 묶인 채 ${(y-S.p.y).toFixed(0)}m 떨어짐, 옆으로 ${Math.hypot(S.p.x-x,S.p.z-z).toFixed(1)}m`,S.ground&&y-S.p.y>20&&Math.hypot(S.p.x-x,S.p.z-z)<2.5);
    const q=S.p.clone();G.keys.KeyW=true;run(60);G.keys.KeyW=false;ok('묶이면 움직이지 못함',S.p.distanceTo(q)<.01);
    run(30);const who=[T.eye];ok('잠시 뒤 다른 도망자를 관전',T.eye===2||T.eye===3);for(let i=0;i<3;i++){tag.lookNext(1);run(1);who.push(T.eye)}ok('관전 순서 '+who,new Set(who).size>=3&&who.includes(1)&&who.includes(0));
    while(T.eye!==1)tag.lookNext(1);run(2);const c=G.camera.position.distanceTo(T.bots[0].p);tag.lookNear();run(2);ok(`술래 시점 거리 ${c.toFixed(1)}m, 눈높이 ${G.camera.position.distanceTo(T.bots[0].p).toFixed(1)}m`,c<9&&G.camera.position.distanceTo(T.bots[0].p)<1.6&&S.p===P0);
    {/* 관전하는 동안에는 S.p 가 보는 사람의 자리다(loop.js). 구역 벽이 그 자리를 되밀지 않는다 */const z0=T.zone,e=[2,3].find(i=>!T.out.has(i)),o=G.net.players.get(e),at=S.p.clone();while(T.eye!==e)tag.lookNext(1);run(30);let mv=0;T.zone=(z0+7)%G.ZONES.length;for(let i=0;i<60;i++){const a=o.R.S.p.clone();run(1);if(a.distanceTo(o.R.S.p)>8)mv++}const w=!!tag.watched();T.zone=z0;S.p.copy(at);S.prev.copy(at);S.v.set(0,0,0);run(2);ok(`관전 중에는 구역 벽이 보던 사람의 자리를 건드리지 않음 (튄 횟수 ${mv})`,w&&mv===0)}
    tag.startTag();run(2);ok('새 판이 시작되면 풀려나고 시점도 돌아옴',!S.bound&&G.cam.fp&&!tag.watched());G.setView(false);
  }
  process.exit();
}else{
  const E=(await import('./env.mjs')).E;G.start();tag.startTag();const T=tag.TAG;run(3);ok('술래잡기 봇 3명, 구역 '+G.ZONES[T.zone].ko,net.players.size===3&&G.zoneAt(S.p.x,S.p.z)===T.zone&&S.swing);
  T.it=1;T.it0=1;T.head=0;T.t=55;let out=0,far=0,last=null,jump=0;const b=T.bots[0];
  for(let i=0;i<60*200&&!T.over;i++){run(1);if(G.zoneAt(S.p.x,S.p.z)!==T.zone)out++;for(const q of T.bots)if(G.zoneAt(q.p.x,q.p.z)!==T.zone)far++;if(last)jump=Math.max(jump,last.distanceTo(b.p));last=b.p.clone();if(i===200){S.p.set(11.5,33,-9);S.prev.copy(S.p)}}
  ok(`한 판 종료: ${T.win==='it'?'술래':'도망자'} 승, 남은 시간 ${T.t.toFixed(0)}초, 잡힌 사람 ${T.out.size}`,T.over>0&&(T.win==='run'?T.t<=0:T.out.size===3));ok(`구역 이탈 ${out}/${far}프레임, 봇 한 프레임 최대 이동 ${jump.toFixed(2)}m`,out<20&&far===0&&jump<1);
  { // 잡기: 가까이 보고 있으면 덮치고, 옥상에 있어도 봇이 따라 올라온다
    tag.startTag();run(2);T.it=0;T.head=0;T.t=170;T.out.clear();const q=T.bots[0],V3=S.p.constructor,go=()=>{S.p.copy(q.p).add(new V3(0,0,-12));S.prev.copy(S.p);S.v.set(0,0,6);S.ground=false;G.cam.yaw=0;G.cam.pitch=0};let n=0;
    go();for(;n<240&&!T.out.has(1);n++){const d=q.p.clone().sub(S.p);G.cam.yaw=Math.atan2(d.x,d.z);G.cam.pitch=-Math.atan2(d.y,Math.hypot(d.x,d.z));run(1)}ok(`술래가 12m 앞의 도망자를 덮쳐 잡음 ${(n/60).toFixed(1)}초`,T.out.has(1));
    tag.startTag();run(2);T.it=1;T.head=0;T.t=170;T.out.clear();T.out.add(2);T.out.add(3);const c=T.bots[0].p,x=c.x,z=c.z;let top=0;for(let i=0;i<60*14&&!T.out.has(0);i++){S.p.set(x,45,z);S.prev.copy(S.p);S.v.set(0,0,0);run(1);top=Math.max(top,T.bots[0].p.y)}ok(`높은 곳에 있어도 술래 봇이 따라옴 ${top.toFixed(0)}m`,T.out.has(0));
    T.over=1;T.win='it';
  }
  const it=T.it;run(60*9);ok('다음 판은 다른 술래',T.over===0&&T.it!==it&&T.t>170);
  G.toMenu();const h=T.t;run(120);ok('메뉴에서는 멈춤',T.t===h);
  tag.stopTag();ok('끝내면 정리',net.players.size===0&&G.mods.events.EV.length===0);
  net.host=net.live=true;tag.startTag();run(5);ok('방에 혼자면 기다림',T.wait);G.netTest.gotState(2,{...G.netTest.pack(),c:2});run(2);ok('참가자가 오면 시작',!T.wait&&T.t>175);
  T.it=2;T.head=0;T.out.add(0);run(3);const tied=!!S.bound;G.netTest.drop(2);run(3);ok('술래가 나가도 멈추지 않고, 묶였던 사람은 풀림',T.wait&&tied&&!S.bound);process.exit();
}}
