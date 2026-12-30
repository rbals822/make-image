---
name: make-image
description: >-
  어느 레포에서든 AI 이미지를 실제로 생성해 PNG 파일로 저장한다 — 함께 담긴 gti(god-tibo-imagen)를
  감싼 스크립트로 프롬프트·크기·참조 이미지를 넘겨 한 장씩 만들고, PNG 검증·C2PA 메타 제거·
  (선택) 투명 배경 알파 실측·트리밍·rembg 배경 제거 폴백까지 한다. "이미지 만들어줘", "이미지 생성해줘",
  "배경 이미지 하나 뽑아줘", "아이콘/일러스트/썸네일 PNG 만들어", "투명 배경 오브젝트 이미지",
  "이 참조 이미지로 비슷하게 생성" 처럼 **파일로 된 이미지 결과물**을 원할 때 쓴다. 호출마다 비용이
  나가므로 dry-run 과 사용자 승인을 먼저 거친다. 경계 — 프롬프트 문장만 원하는 요청,
  UI 화면 시안 콘셉트, 글자 합성·레이아웃(텍스트 얹기)은 이 스킬이 아니다
  (생성 이미지는 글자를 정확히 못 그린다 — 글자는 별도 합성).
---

# make-image

함께 담긴 `gti`(`vendor/god-tibo-imagen`, 0.3.1 고정)로 이미지를 한 장씩 생성한다. 스크립트는 `~/.claude/skills/make-image/scripts/` 에 있고
npm 의존이 없다(Node 내장 모듈만).
처음 쓰는 사람은 같은 폴더 `README.md` 의 「설치」를 먼저 따른다.

## ⚠️ 비용 규칙 (먼저 읽는다)

`--dry-run` 없이 부르는 모든 호출은 **실행한 사람의 ChatGPT 계정 사용 한도를 쓰고 되돌릴 수 없다**(생성 1회 = 1장, 결과는 비결정적이라
재생성으로 같은 그림이 나오지 않는다). 강제하는 기계 장치가 없으므로 지키는 주체는 실행하는 에이전트다.

1. 프롬프트 파일을 쓰고 `--dry-run` 으로 요청 형태를 확인한다 (비용 0)
2. 사용자에게 한 번에 보여주고 승인을 받는다: 장수 / 크기 / 모델 / 프롬프트 전문 / 참조 이미지 / 저장 경로 /
   실패 시 재시도 상한(기본 1회)
3. 승인받은 범위만 생성한다. 장수를 늘리거나 프롬프트를 바꾸면 다시 승인받는다
4. "앞으로 다 해도 돼"는 다음 건에 재사용하지 않는다

## 전제 조건

| 무엇 | 확인 | 없으면 |
|---|---|---|
| 전체 준비 상태 | `node $S/setup.mjs --check` | `node $S/setup.mjs` 를 실행한다(파이썬 도구 설치와 로그인까지 한 번에). `gti` 는 이 스킬에 들어 있어 따로 설치하지 않는다 |
| ChatGPT 로그인 | 위 점검표 | `node $S/setup.mjs --login`. 브라우저에서 사용자가 직접 로그인한다. 인증 파일을 직접 읽거나 고치지 않는다 |
| Node ≥ 20 (gti 요구) | `node --version` | 멈추고 보고 |

## 1장 생성 — `cli.mjs`

```bash
S=~/.claude/skills/make-image/scripts
# 1) 프롬프트는 파일로 (셸 인용 문제 회피). 영어 산문 프롬프트를 권장
# 2) dry-run — 네트워크·비용 없음
node $S/cli.mjs --prompt-file <prompt.txt> --size 1024x1024 --out <out.png> --dry-run
# 3) 승인 뒤 실제 생성
node $S/cli.mjs --prompt-file <prompt.txt> --size 1024x1024 --out <out.png> [--image <ref.png>]... [--model gpt-6.1-terra] [--label 01]
```

- `--size`: `auto` `1024x1024` `1536x1024` `1024x1536` `2048x2048` `2048x1152` `3840x2160` `2160x3840` 만. 요청한 크기와 비율은 보장되지 않는다(1024x1024 요청이 1254x1254 나 1536x1024 로 나온 적이 있다). 구도는 프롬프트에 비율을 적고, 결과 크기를 실측한다
- `--image`: 참조 이미지(반복 가능). 캐릭터·스타일 고정용. OpenAI 로 전송되므로 고객 개인정보가 보이는 이미지는 넣지 않는다
- `--model`: 기본 `gpt-6.1-terra` (`GTI_MODEL` 로 변경). `gpt-6-sol`·`gpt-6.1-sol` 은 2026-11-09 부터 생성 단계에서 실패한다. 계정이 받는 모델이 예고 없이 바뀐다 — gti 자체 기본값 `gpt-5.4` 에 이어 `gpt-5.5` 도 2026-10-19 부터 400 으로 거부된다. 400 이면 `node $S/../vendor/god-tibo-imagen/src/cli/generate.js ... --debug --debug-dir <dir>` 의 `response.json` 본문으로 모델 미지원인지 확인한다
- 종료 코드: `0` 성공 / `5` 생성 실패(stderr 에 한국어 원인 분류) / `6` 투명 처리 실패 / `2` 인자 오류나 준비 안 됨
- stdout 은 한 줄 `<label> savedPath=<경로> httpStatus=<n>`. stderr 를 `2>&1` 로 합치지 않는다
- 제한 시간 10분, 자동 재시도 없음. 저장 직후 C2PA 등 메타 청크를 제거한다(픽셀 불변)
- 여러 장은 프롬프트 파일을 장마다 만들어 각각 호출한다. 병렬 실행은 가능하지만 429 가 나오면 멈춘다(「실패 대응」)

## 투명 배경 PNG

`gti` 만으로는 투명이 보장되지 않는다. 투명한 척 체커보드 무늬를 그린 불투명 PNG 가 올 수 있고 눈으로 구분되지 않는다.
그래서 투명이 필요하면 **항상 `--transparent` 를 붙인다**(dry-run 과 실제 생성 모두).

```bash
node $S/cli.mjs --prompt-file <prompt.txt> --size 1024x1024 --out <out.png> --transparent
```

투명 지시문 추가 → 생성 → 알파 실측 → 불합격이면 rembg 로 배경 제거 → 재검사까지 한다. 생성은 1회뿐이다.

- 마지막 stdout 줄 `transparent=ok via=<direct|rembg> file=<...-trim.png>` 의 `file` 이 최종본이다(여백을 잘라 낸 파일)
- `via=rembg` 면 `preview` 파일을 Read 로 열어 확인한다. 왼쪽이 원본, 오른쪽이 배경 제거본이다. rembg 는 배경과 색이 비슷한 부분을
  지우거나 틈에 흰 띠를 남길 수 있다. 훼손됐으면 완료라고 하지 않고 사용자에게 보여준 뒤 재생성 여부를 묻는다
- 종료 코드 `6` 은 이미지는 생성됐지만 투명 처리에 실패했다는 뜻이다. stderr 의 사유를 그대로 보고한다

이미 있는 이미지의 배경만 지울 때는 생성하지 않으므로 사용 한도가 들지 않고, 비용 승인도 필요 없다:

```bash
node $S/cli.mjs --cutout <원본 이미지> --out <out.png>
```

## JS 에서 직접 쓰기

```js
// 정적 import 는 문자열 리터럴만 받는다 — 홈 경로를 쓰려면 동적 import
const { homedir } = await import('node:os');
const { pathToFileURL } = await import('node:url'); // Windows 의 C:\ 경로는 URL 로 바꿔야 import 된다
const { generate, defaultModel } = await import(pathToFileURL(`${homedir()}/.claude/skills/make-image/scripts/gti.mjs`).href);
const info = await generate({ prompt, size: '1024x1536', references: [], output: 'out.png', model: defaultModel });
// → { isPng, width, height, hasAlpha, httpStatus, strippedChunks }  실패 시 한국어 메시지로 throw
```

## 보고

생성 후 사용자에게: 저장 경로 / 실제 크기(`info.width×height` 또는 파일 실측) / 실패·재시도 횟수 /
투명이면 알파 판정 결과. 이미지는 Read 로 직접 열어 프롬프트와 맞는지 확인한 뒤 "생성 완료"라고 쓴다 —
종료 코드 0 은 "PNG 가 저장됐다"는 뜻이지 "원하는 그림이다"가 아니다.

## 실패 대응

| stderr 분류 | 조치 |
|---|---|
| 생성 이미지 없음 | sol 계열 모델이면 `gpt-6.1-terra` 로, 이미 terra 면 `gpt-6-astra` 로 바꿔 1회 대조 (승인된 재시도 상한 안에서) |
| 모델 미지원 / HTTP 400 | `--model` 값 확인. 바꿔서 재시도하려면 사용자에게 알린다 |
| 인증·접근 거부 | 멈추고 `node $S/setup.mjs --login` 으로 재로그인 요청 |
| 호출 한도(429) | 계정의 이미지 생성 한도 소진일 수 있다. 바로 재시도하지 않고 `node $S/../vendor/god-tibo-imagen/src/cli/generate.js ... --debug --debug-dir <dir>` 의 `response.json` 에서 `resets_in_seconds` 를 확인해 보고 |
| 네트워크 | 1회 재시도 후 보고 |
| 원인 미상 | 인증 문제로 단정하지 않는다. stderr 요지를 그대로 보고 |
