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

부품의 `mod`: `arms legs`(1인칭에서도 보임), `outfit armor`(몸통), `hood mask`(머리 쪽, 1인칭에서 숨김).
`--fast` 결과는 `blend/<이름>_fast.blend` 와 `test/out/<이름>.glb` 에 따로 저장되므로 `preview.py <이름>_fast …` 로 본다.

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
