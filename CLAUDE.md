# Project Deep Blue: 작업 안내

브라우저에서 바로 도는 3D 바다 게임(three.js r160). 빌드 단계와 서버가 없다. 게임 설명과 조작은 README.md, 전체 구조의 의도는 docs/DESIGN-VOYAGE.md, 모델 상태는 docs/MODEL-AUDIT.md, 남은 일은 docs/BACKLOG.md.

## 실행

- `index.html`을 Chrome으로 연다(`file://` 그대로 동작). 첫 로딩은 에셋 해독 때문에 느린 노트북에서 1분을 넘기기도 한다.
- 자주 쓰는 주소 옵션: `?autostart&q=low&noevents&noweather`

## 확인 (고친 뒤 이 순서로)

1. `node tools/dev/check.mjs`: 브라우저 없이 몇 초. 문법, 화면 요소 id, 저장 기록 이어받기, 레이스 코스, 인양 위치, 손이 손잡이에 맞게 쥐어지는지.
2. `index.html?selftest=voyage`: 낚시 → 배송 레이스 3코스 → 인양 → 장비까지 자동 플레이. 결과는 콘솔과 `DB.selftestResult`.
3. `index.html?selftest`: 전체 점검. 2번을 포함한다. 끝나면 저장 기록을 되돌린다.
4. 화면을 바꿨으면 실제 게임 화면을 찍어 본다: `tools/dev/shot.mjs`(Chrome 경로가 다르면 환경 변수 `CHROME`). 상태는 `DB.debug.*`로 만든다. 손 모양만 볼 때는 `tools/dev/handview.html`(`?glove`는 잠수 장갑).

자동 점검은 헤드리스 크롬을 쓰므로 한 번에 하나만 띄운다. 프레임은 같은 옵션, 같은 해상도로 전후를 잰다.

## 구조

- 모든 스크립트는 전역 `DB`를 공유하는 일반 `<script>`다. ES 모듈과 `fetch`는 `file://`에서 막히므로 쓰지 않는다. 새 파일은 `index.html`에 순서대로 넣는다.
- `src/engine` 렌더링·에셋·소리, `src/world` 바다·하늘·해저·날씨, `src/game` 놀이 규칙. `main.js`가 상태(title/boat/dive)와 이벤트를 잇는다.
- 한 바퀴를 잇는 파일: `voyage.js`(어창·코인·부품·장비·수첩), `race.js`(배송 레이스), `salvage.js`(인양 잠수). 수치는 대부분 `voyage.js` 위쪽 표에 있다.
- `hands.js`는 1인칭 팔(맨손과 잠수 장갑)을 뼈대로 움직이고, 잡는 물건 굵기에 맞춰 손가락 마디를 굽힌다. 쥐는 물건은 `GRIPS` 표에 있다. `diver.js`는 물속에서 보이는 몸과 발차기다. 모델은 `assets/rig.js`에 있다.
- `assets/rig.js`는 `tools/blender/*.py`(블렌더 4.5, 화면 없이)와 `tools/build_rig.mjs`가 만든다. 만드는 순서는 `tools/blender/README.md`.
- 나머지 `assets/*.js`는 `tools/build_assets.mjs`가 만든 것이라 손으로 고치지 않는다. `demo/`는 `tools/build_demo.mjs`가 만든다.

## 저장 데이터

`localStorage['deepblue.log.v1']` 한 칸을 쓴다.

```
{ best: { 어종: { n, L, kg, by } }, count, score,
  voy: { v:1, coins, parts, laps, salvaged, want, gear:{reel,engine,tank,spear},
         hold:[{key,kg,v}], marks:[{x,z,tier}], races:[{best,runs,grade} ×3] } }
```

- 플레이어의 기록이 들어 있다. 키 이름을 바꾸거나 기존 칸을 지우지 않는다.
- `voy`가 없는 예전 기록도 그대로 읽는다. 점수의 10%(최대 2,000)를 시작 코인으로 준다.
- 칸을 더할 때는 `voyage.js`의 `migrate`에서 빠진 값과 깨진 값을 처리하고 `check.mjs`에 예전 형식을 추가한다.

## 배포

GitHub Pages가 `main` 브랜치 최상위를 그대로 띄운다. `main`에 합치면 별도 단계 없이 1~2분 안에 공개 데모가 바뀐다. 작업은 브랜치와 PR로 하고, 주인이 확인한 뒤 합친다.

## 지킬 것

- 게임 안 글과 문서는 한국어.
- 화면은 기존 패널(`.glass`, `.dexcard`)과 색 변수를 다시 쓴다. 새 버튼은 작은 보조 버튼(`.mini`).
- 캐릭터 선택창은 만들지 않는다(주인 결정).
- 공개 저장소다. 개인 정보와 비밀 값을 넣지 않는다.
- 문서 사진은 `docs/images`에 용량을 줄여 두고 게임에서 불러오지 않는다.
