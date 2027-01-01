# 캐릭터 제작 공정

도형 조립이 아니라, 인체 데이터에서 만든 하나의 스킨 메시와 그 위에 맞춘 의상, 갑옷을 GLB 로 내보낸다.

    tools/.venv/Scripts/python.exe tools/char/build.py asher          # 본 해상도, 약 2분
    tools/.venv/Scripts/python.exe tools/char/build.py asher --fast   # 절반 해상도, 약 30초
    tools/.venv/Scripts/python.exe tools/char/preview.py asher 그림.jpg full|head|detail|joint
    node build.mjs                                                    # 게임에 넣기

예전 모델과 비교: `node test/pose_dump.mjs` 로 게임 자세를 뽑고
`compare.py asher 그림.jpg run,fight 40` 을 실행한다. 같은 관절값, 카메라, 조명으로 왼쪽에 예전, 오른쪽에 새 모델을 그린다.

| 파일 | 하는 일 |
|---|---|
| `asher.py` | 애셔의 체형, 의상, 갑옷, 머리카락, 고유 무늬. 새 캐릭터는 이 파일을 본떠 만든다 |
| `hero0.py` | 애셔의 얼굴과 체형 수치 |
| `mh.py`, `body.py` | 인체 데이터를 게임 뼈대 길이에 맞추고 가중치와 표면 지도를 만든다 |
| `kit.py` | 판금, 천, 띠, 사슬 같은 부품을 몸 표면에 맞춰 만드는 도구 |
| `skin.py`, `hair.py` | 머리, 활동복, 장갑, 눈, 머리카락 |
| `mats.py`, `bake.py` | 강철, 청동, 가죽, 천, 피부 재질 계산과 텍스처 굽기 |
| `finish.py` | 표정 애니메이션, GLB 용량 줄이기 |
| `bosskit.py`, `boss_<이름>.py` | 레이드 빌런 공용 도구와 빌런 하나하나. 아래 '빌런 만들기' |
| `bossview.py` | 게임 몸짓으로 빌런을 그리고, 무기가 몸을 뚫는지 센다 |
| `blend/*.blend` | 고칠 수 있는 원본(뼈대, 가중치, 표정, 재질, 그림 포함) |

- 교체 단위(모듈): `m_head m_hair m_hood m_mask m_outfit m_armor m_arms m_legs`, 멀리서 쓰는 `*_far`.
- 재질은 의상 2048, 피부 1024, 머리카락 512 세 장 묶음이다(색, 법선, 차폐/거칠기/금속, 발광).
- `.blend` 를 손으로 고친 뒤 `build.py` 를 다시 돌리면 덮어쓰므로, 손으로 고친 파일은 다른 이름으로 저장한다.

## 새 캐릭터 만들기

`asher.py` 와 같은 모양의 파일 하나를 만든다. 공용 파일(`kit mats build body skin bake finish hair`)은 고치지 않아도 된다.

| 이름 | 뜻 |
|---|---|
| `spec()`, `W` | 체형과 얼굴(인체 변형 이름 → 세기), 몸통 너비 |
| `build(b)` | 부품 목록. `panel`(판금), `sheet`(천), `sweep`(띠), `revolve`(회전체), `chain`, `foot`, `flip_x`(대칭) |
| `TAILS` | 옷자락 뼈 `t0 t1 …`: (이름, 부모, 시작점, 끝점). 앞뒤와 좌우는 위치로 자동 판정 |
| `EXTRA` | 더 필요한 뼈. `lamp` 는 진자처럼 흔들리고, `wingL wingR` 은 활공할 때 펴진다(크기 변화) |
| `HAIR IRIS SKIN SUIT GLOVE STEEL EMIT` | 머리색, 눈동자색, 피부 옵션, 활동복·장갑·강철 색, 발광 세기 |
| `MATS`, `material(mt, c, m)` | 직접 정의하는 재질 이름과 계산 |
| `finish(out, c, pid, parts, m)` | 부품 고유의 그림(발광 홈, 문양) |
| `hair(b)` | 머리카락 카드. 없으면 생략 |
| `MOUTH = True` | 입이 드러난 얼굴. 이와 혀, 입 안의 색, 말하는 입 모양 키를 더 만든다(카젠, 셀레인). 가면이나 투구로 입을 가린 캐릭터는 두지 않는다 |

부품의 `mod`: `arms legs`(1인칭에서도 보임), `outfit armor`(몸통), `hood mask`(머리 쪽, 1인칭에서 숨김).
`--fast` 결과는 `blend/<이름>_fast.blend` 와 `test/out/<이름>.glb` 에 따로 저장되므로 `preview.py <이름>_fast …` 로 본다.
환경 변수 `CHAR_OUT=폴더` 를 주면 GLB 를 그 폴더에 쓴다(다른 작업 폴더의 assets 에 바로 넣을 때).

### 얼굴

머리 메시(`m_head`)의 모양키를 게임(`src/models.js` 의 `faceOf`)이 그때그때 움직인다. 인체 데이터의 표정 목표를 섞어 만들고 얼굴 꼭짓점만 담는다.

| 모양키 | 쓰임 |
|---|---|
| `blinkL blinkR` | 눈 깜빡임과 평소의 눈꺼풀 높이 |
| `lookX lookY` | 눈알 돌리기. 1 이 0.38 라디안, + 는 캐릭터의 왼쪽과 위 |
| `frown up sad squint` | 눈썹 모으기, 올리기, 안쪽만 올리기(슬픔), 눈 가늘게 뜨기 |
| `open grit` | 턱 벌리기, 이 악물기 |
| `wide round smile` | `MOUTH` 캐릭터만: 입을 옆으로 당기기(이, 에), 오므리기(오, 우), 웃기 |

`MOUTH` 캐릭터는 인체의 보조 메시에서 이와 혀를 가져오고(`skin.mouth`), 입술 뒤 주머니를 젖은 검붉은 살로 칠한다(`skin.oral`, `mats.oral`).
모양키만 가까이서 보려면 `finish.faces` 가 넣은 표정 애니메이션을 지우고 값을 줘야 한다(애니메이션이 남아 있으면 값이 덮인다).

## 빌런 만들기

6~8m 거대 빌런. 영웅과 같은 공정이고, `bosskit.py` 를 쓰며 `boss_volga.py` 를 본뜬다. 사람 크기로 만들면 게임이 키운다.

    export PYTHONIOENCODING=utf-8                                               # 아래는 Git Bash 기준
    tools/.venv/Scripts/python.exe tools/char/build.py boss_volga --fast        # 약 10초. 본 해상도는 약 40초 → assets/boss_volga.glb
    OUT=V node build.mjs                                                        # 몸짓을 읽을 게임 묶음(한 번만). OUT 을 빼면 배포본을 덮어쓴다. 여럿이 함께 일하면 OUT 을 저마다 다르게
    node test/boss_dump.mjs 0 --fast                                            # 0 = BOSS 표 순서. 몸짓 22개, 크기, 이상값 (--fast 를 빼면 assets 의 것)
    tools/.venv/Scripts/python.exe tools/char/bossview.py boss_volga_fast 그림.jpg stand@20 smash1@-60 stand@5@head@1.2 stand@30@far
    tools/.venv/Scripts/python.exe tools/char/bossview.py boss_volga_fast --clip   # 몸짓마다 무기와 몸이 겹친 삼각형 수
    tools/.venv/Scripts/python.exe tools/ui/portrait.py boss_volga              # 메뉴 초상 assets/ui/b0.webp

순서
1. `K.shape('brute|lean|lord|lady')` 로 체형을 고르고 큰 덩어리(머리, 어깨, 등, 무기, 자락)만 세워 실루엣부터 본다.
2. `under(b)`: 속옷 `thick`, 장갑 `mitts`. 갑옷에 가려지는 면은 `cull` 로 뺀다. 얼굴이 안 보이면 `face(b)` 는 `noface`, 보이면 `face` 를 빼고 `SKINSIZE = 512`, `SKIN = dict(scar=0., beard=0.)`, `thick(…, top=.56)`. 이때 목둘레 끝이 들쭉날쭉하니 깃이나 목 판금으로 꼭 덮는다.
3. 판금 → 관절 부품 → 무기 → 자락 → 작은 장식 순서로 붙이고, 검은 심장회 문양 `heart` 를 가슴에 하나 단다.
4. `material` 에서 고유 색만 바꾸고 나머지는 `K.material` 로 넘긴다. 넓은 면의 재질 차이, 빛나는 곳 3~5군데를 먼저 맞춘다.
5. `boss_dump` → `bossview` 로 서기, 걷기, smash sweep raise toss point gather stomp jump roar, kneel 을 보고 `--clip` 으로 무기를 고친다.
6. 본 빌드 → 그림 → 초상.

| 묶음 | 함수 |
|---|---|
| 체형, 모으기 | `shape` `lin`(색) `bag`(add, pair 좌우) `other`(오른쪽에만) `one`(합치기) `tally`(부품별 삼각형 수) |
| 자리 잡기 | `axes`(방향 틀) `scatter`(여러 개 찍기) `spots`(표면에 흩뿌리기) `mixw`(두 뼈 사이) `loop` `bump` |
| 몸 | `thick`(두꺼운 옷) `mitts` `boots`(왼쪽만, 앞코 쇠 `cap`) `noface` `cull`(가려진 면) `thin`(삼각형 줄이기) |
| 무기 | `grip`(주먹이 쥐는 축) `haft`(자루) `edge`(날) `links`(굵은 사슬) |
| 쇠붙이 | `lathe`(회전면) `studs`(rivet, nut, wing) `bricks`(깎은 상자) `disc` `porthole`(둥근 창, 등, 눈금) `rim`(테) `tank` `hose` |
| 자라난 것 | `barnacles` `crystal`(items 배율은 m 단위 너비, 높이, 너비) `horn`(뿔, 산호, 가시) `ribbon`(해초, 덩굴) |
| 천 | `hang`(치마, 앞치마, 망토. `TAILS` 까지 등록) |
| 문양 | `heart` |
| 재질 | `metal` `cloth` `tanned` 와 이름 목록 `MATS` → `material(mt, c, acc, **바꿀 값)` |
| 영웅 도구 | `loft oval shell turn blade frame hug ring rod rv taper` 와 `kit` 전부를 그대로 쓴다 |

빌런 파일에서만 쓰는 선택 항목(영웅에는 영향 없음)

| 이름 | 뜻 |
|---|---|
| `BONES` | 뼈 길이. `shape` 가 준다 |
| `face(b)`, `under(b)` | 머리와 속옷을 직접 만든다 |
| `SIZE SKINSIZE HALF WEBP FAR` | 텍스처 크기, 절반으로 저장할 그림, 압축, 먼 모델 비율 |
| `LOOSE` | 흔들리는 부품의 이름 머리말. 몸에 그늘을 굽지 않는다 |
| `EXTRA` | 네 번째 값으로 회전을 줄 수 있다. `spinA spinB` 는 지역 Z축으로 돈다. n 방향을 축으로 하려면 `R = axes(n)[:, [0, 2, 1]] * [1, -1, 1]` 을 뼈와 `ring` 에 함께 쓴다 |
| `ACC`, `PORTRAIT` | 속성 빛 색, 초상 구도(얼굴 높이, 몸 방향, 고개, 화각, 빛 세기) |

주의
- 용량이 먼저 찬다. 가까이 1천 삼각형이 약 22KB, 먼 것은 약 27KB 다. 가까이 4만 2천, 멀리 9천, `WEBP = 77` 이 1.64MB 였다. 상한 1.7MB.
- 무기는 `wrR` 하나에만 붙인다. 게임은 손목을 돌리지 않으므로 `grip` 의 `tilt` 와 자루 길이로 겹침을 푼다.
- 자락의 부모는 `pelvis spine chest neck head clL clR` 만 된다. 앞자락(|x| < .11, z > 0)은 무릎을 따라 들리고 나머지는 뒤나 옆으로 흔들린다. 이름은 `t0 t1 …` 을 빠짐없이 잇는다.
- 한 `scatter`/`bricks` 안의 사본은 그림과 그늘을 나눠 쓴다. 하나라도 가려지는 자리에 있으면 모두 검어지니 따로 만든다.
- 빛나는 문자와 띠 같은 고유 그림은 도구가 없다. `boss_volga.finish` 의 닻 문자를 본떠 부품의 `c['u'] c['v'] c['su'] c['sv']` 로 그린다.
- 투구와 목 테는 같은 축의 원으로 만든다. 고개가 1라디안까지 돈다.
- 텍셀이 약 2mm 라 무늬는 영웅보다 2~3배 크게. 발광은 진한 색으로(밝게 하면 희게 날아간다).
- `taper`/`edge` 의 단면 폭을 1 로 두고 배율로 날 폭을 주면 그림 조각이 폭 몇 미터로 잡혀 텍스처 대부분을 차지하고 나머지가 모두 흐려진다. `edge(…, fit=True)` 나 `fit(부품, 실제 폭)` 을 쓴다. 제작 기록의 "1m = N 텍셀" 이 본 제작에서 300 아래면 이것부터 의심한다.
- 무릎 아래까지 오는 외투와 뒷자락은 `tailbones(b, 자락 수)` + `drape` 로 다리 뼈를 섞어야 다리가 뚫지 않는다. 자락 수는 `TAILS` 개수와 정확히 같아야 한다(다르면 `KeyError: t4_0`). 가죽 외투는 몫 .3~.6, 통 넓은 바지 위는 .55~.85. 양다리에 걸친 뒤판은 `drape2`. 가운데 그림은 다리가 모일 때 눌리니 몫을 .5 쯤으로 하고 허리 가까이 둔다. `--clip` 은 무기만 재므로 `walk@160 walk2@200` 그림으로 확인한다.
- 천의 겉감이 몸 쪽을 보면 그 바깥에 안감(`_in`, `c['inn']` = 1)이 덮여 겉 무늬가 사라진다. `hang` 의 `top(u)` 는 각도가 줄어드는 쪽으로(`lerp(a1, a0, u)`, a0 < a1) 준다. `sheet` 결과의 한 겹에만 `turn` 을 걸어도 같은 일이 생긴다. 빌드는 알려 주지 않으니 겉 무늬가 보이는지 그림으로 확인한다.
- `bricks` 등에 주는 틀은 행렬식이 +1 이어야 한다(-1 이면 면이 뒤집혀 까맣다). `cull` 은 팔 안쪽 옷까지 지워 팔을 들 때 겨드랑이가 뚫리니 `keep` 으로 팔을 남긴다(`boss_vargon.under`).
- 초상에서 긴 무기가 얼굴을 가리면 캐릭터 파일의 `POSE = dict(shR=(x, y, z), elR=…)` 로 팔만 따로 돌린다. 전신 그림에서 뿔이나 무기가 잘리면 `bossview --zoom 1.15`.
- `pair(K.hang(…))` 은 쓰지 않는다. 오른쪽 사본이 왼쪽 자락 뼈에 그대로 붙는다. 사본의 `W` 를 `tail:` 새 이름으로 바꾸고 `TAILS` 에도 따로 넣는다(`boss_roselin.skirt`). 가중치가 배열인 부품은 `flip_x` 대신 `skin.flip(x, b)`.
- 얇은 천과 꽃잎은 `sheet(…, th=.0008, back=True)[:2]` 로 테두리 띠를 빼면 삼각형이 크게 준다. 같은 모양을 크기만 바꿔 여러 뼈에 달 때는 `Part(…, mirror=원본 이름)` 으로 그림을 나눠 쓴다(`boss_necros.pose_`). 이때 그늘도 원본 것이라 가려지지 않는 쪽을 원본으로 둔다. 안감 색이 겉과 다른 겉옷은 두께를 .02 로 두고 안감을 어둡게 한다. 얇으면 먼 모델과 굽힌 자세에서 안감이 겉으로 얼룩처럼 비집고 나온다(다른 천이 뚫은 것처럼 보인다).

## 환경 다시 만들기

    py -3.13 -m venv tools/.venv
    tools/.venv/Scripts/python.exe -m pip install bpy==5.3.1 pillow
    tools/.venv/Scripts/python.exe tools/char/fetch.py

## 출처와 라이선스

| 항목 | 출처 | 라이선스 | 게임에 포함 |
|---|---|---|---|
| 인체 기본 메시, 변형 목표, 가중치 | MakeHuman / MPFB2 공식 저장소, 커밋 33c2ef9af4 | CC0 1.0 (`makehuman/LICENSE.ASSETS.md`) | 변형해서 포함 |
| Blender (bpy 5.3.1) | Blender Foundation, PyPI | GPL | 제작 도구로만 사용 |
| NumPy, Pillow | PyPI | BSD, MIT-CMU | 제작 도구로만 사용 |
| three.js (GLTFLoader 등) | npm | MIT | 포함 |
| 의상, 갑옷, 텍스처, 머리카락 | 이 폴더의 스크립트로 직접 생성 | 자체 제작 | 포함 |

## 되돌리기

- 게임 안에서 비교: 개발자 콘솔에서 `__game.classic(true); __game.setChar(0)`.
- 완전히 되돌리기: `backup/모델교체전_2026-12-30/` 의 내용을 프로젝트 폴더에 덮어쓴다(`SHA256.txt` 로 확인).
