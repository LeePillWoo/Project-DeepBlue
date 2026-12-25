# 블렌더로 만드는 모델

`assets/rig.js`(1인칭 팔, 잠수하는 몸과 장비, 작살총, 내 보트, 라이벌 보트, 인양 화물, 범선의 돛, 만타가오리, 산호·해초·바위)를 다시 만드는 방법. 블렌더 4.5 LTS, 화면 없이 돌린다. 한 번에 하나만 돌리고 브라우저와 함께 띄우지 않는다.

1. [Human Base Meshes 묶음](https://download.blender.org/demo/asset-bundles/human-base-meshes/) v1.4.1(CC0)을 받아 압축을 푼다. 저장소에는 넣지 않는다.
2. 저장소 최상위에서 차례로 돌린다. 결과는 `raw/rig/`(저장소 제외)에 쌓인다.

```
blender -b human_base_meshes_bundle.blend --factory-startup --python tools/blender/hands.py
blender -b human_base_meshes_bundle.blend --factory-startup --python tools/blender/diver.py
blender -b --factory-startup --python tools/blender/speargun.py
blender -b --factory-startup --python tools/blender/boat.py
blender -b --factory-startup --python tools/blender/racer.py
blender -b --factory-startup --python tools/blender/cargo.py
blender -b --factory-startup --python tools/blender/sails.py
blender -b --factory-startup --python tools/blender/manta.py
blender -b --factory-startup --python tools/blender/reef.py -- --coral
blender -b --factory-startup --python tools/blender/reef.py -- --rocks
node tools/build_rig.mjs
```

`hands.py`를 뺀 스크립트는 뒤에 `-- --preview <경로 앞부분>`을 붙이면 확인용 사진도 남긴다.

| 파일 | 하는 일 |
|---|---|
| `common.py` | 굽기, 게임 형식으로 담기, 좌표 바꾸기 |
| `kit.py` | 장비용 부품(단면 잇기, 관, 둥근 상자)과 재질 |
| `hands.py` | 스캔한 몸에서 왼팔을 잘라 뼈대를 심고 맨살과 장갑을 굽는다. 오른팔은 게임에서 뒤집는다 |
| `diver.py` | 같은 몸에 잠수복과 장비를 입힌다 |
| `speargun.py` | 작살총. 고무줄은 당긴 모양과 풀린 모양 두 벌. 외부 모델 없음 |
| `boatkit.py` | 두 보트가 함께 쓰는 판, 두꺼운 판, 마무리 |
| `boat.py` | 내 보트와 선실 안. 재질은 게임 것을 쓰고 구석 그늘만 굽는다. 외부 모델 없음 |
| `racer.py` | 라이벌 경주 보트. 외부 모델 없음 |
| `cargo.py` | 인양 화물 3종(부품 궤짝, 배 엔진, 청동 대포)과 난파선의 대포·닻. 한 장의 그림을 나눠 쓴다. 외부 모델 없음 |
| `sails.py` | 범선 돛 여섯 장과 줄. 찢긴 자리는 투명한 그림이다. 외부 모델 없음 |
| `manta.py` | 만타가오리와 그 피부. 외부 모델 없음 |
| `reef.py` | 산호·해면·감태(`--coral`)와 바위(`--rocks`), 가까운 모양과 먼 모양. 외부 모델 없음 |

고친 뒤에는 `node tools/dev/check.mjs`가 쥐는 자세를 잰다. 눈으로는 `tools/dev/handview.html`(`?glove`는 장갑)로 본다.
