# 블렌더로 만드는 모델

`assets/rig.js`(1인칭 팔, 잠수하는 몸과 장비, 작살총)를 다시 만드는 방법. 블렌더 4.5 LTS, 화면 없이 돌린다. 한 번에 하나만 돌리고 브라우저와 함께 띄우지 않는다.

1. [Human Base Meshes 묶음](https://download.blender.org/demo/asset-bundles/human-base-meshes/) v1.4.1(CC0)을 받아 압축을 푼다. 저장소에는 넣지 않는다.
2. 저장소 최상위에서 차례로 돌린다. 결과는 `raw/rig/`(저장소 제외)에 쌓인다.

```
blender -b human_base_meshes_bundle.blend --factory-startup --python tools/blender/hands.py
blender -b human_base_meshes_bundle.blend --factory-startup --python tools/blender/diver.py
blender -b --factory-startup --python tools/blender/speargun.py
node tools/build_rig.mjs
```

`diver.py`와 `speargun.py`는 뒤에 `-- --preview <경로 앞부분>`을 붙이면 확인용 사진도 남긴다.

| 파일 | 하는 일 |
|---|---|
| `common.py` | 굽기, 게임 형식으로 담기, 좌표 바꾸기 |
| `kit.py` | 장비용 부품(단면 잇기, 관, 둥근 상자)과 재질 |
| `hands.py` | 스캔한 몸에서 왼팔을 잘라 뼈대를 심고 맨살과 장갑을 굽는다. 오른팔은 게임에서 뒤집는다 |
| `diver.py` | 같은 몸에 잠수복과 장비를 입힌다 |
| `speargun.py` | 작살총. 외부 모델 없음 |

고친 뒤에는 `node tools/dev/check.mjs`가 쥐는 자세를 잰다. 눈으로는 `tools/dev/handview.html`(`?glove`는 장갑)로 본다.
