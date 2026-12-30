![make-image: 햇빛이 파란 유리 우산을 지나 바닥에 물결무늬를 만드는 사진](docs/images/hero.jpg)

*이 페이지의 사진과 아이콘은 모두 이 스킬로 만든 AI 이미지입니다. 제목과 설명 글자만 따로 얹었습니다. 프롬프트: [유리 우산](docs/source/prompts/hero.txt), [3D 우산 아이콘](docs/source/prompts/umbrella.txt), [주전자](docs/source/prompts/kettle.txt)*

# make-image

Claude Code에서 "이미지 만들어줘"라고 하면 AI 이미지를 실제 PNG 파일로 만들어 주는 스킬입니다.
각자 본인 ChatGPT 계정으로 생성합니다. 이 저장소에는 계정이나 토큰이 들어 있지 않습니다.

- **이미지 만들기**: 배경, 아이콘, 일러스트, 썸네일
- **배경 없는 PNG 만들기**: 실제로 투명한지 픽셀까지 검사
- **기존 이미지의 배경 지우기**: ChatGPT 사용 한도를 쓰지 않음
- **참조 이미지와 비슷하게 만들기**

## 설치

[Node](https://nodejs.org) 20 이상과 [Python](https://www.python.org/downloads/) 3.9 이상이 있는 PC의 터미널에서 아래 한 줄을 실행합니다. (Windows는 Git Bash)

```bash
git clone https://github.com/rbals822/make-image.git ~/.claude/skills/make-image && node ~/.claude/skills/make-image/scripts/setup.mjs
```

이미지 생성 도구와 배경 제거 도구가 함께 준비됩니다. 브라우저가 열리면 본인 ChatGPT 계정으로 로그인하세요.
아래처럼 모두 ✅ 면 끝입니다. Claude Code를 새로 열면 스킬이 잡힙니다.

```text
✅ 이미지 생성 도구 gti
✅ ChatGPT 로그인
✅ 투명 검사 도구 Pillow
✅ 배경 제거 도구 rembg
```

## 사용 방법

Claude Code에 평소 말하듯 요청합니다. Claude가 무엇을 만들지 먼저 보여주고, **승인해야 생성합니다.**

![사용 흐름: 요청하면 Claude가 장수, 크기, 모델, 프롬프트, 저장 위치를 보여주고 승인 뒤에 만든다](docs/images/how-to-use.jpg)

*대화는 흐름을 설명하는 예시이고, 오른쪽 우산은 실제로 생성한 결과입니다. 같은 요청도 매번 다르게 나옵니다.*

### 이렇게 말해 보세요

| 하고 싶은 일 | 요청 예시 |
|---|---|
| 배경 이미지 만들기 | "밝은 사무실 책상 배경 이미지를 가로로 하나 만들어줘. 가운데는 비워줘" |
| 배경 없는 아이콘 만들기 | "파란 우산 3D 아이콘을 투명 배경으로 만들어줘" |
| 비슷한 스타일로 만들기 | "style.png 와 같은 스타일로 자물쇠 아이콘을 만들어줘" |
| 배경 지우기 | "kettle.png 배경만 지워줘" |
| 다시 만들기 | "같은 구도로 색만 초록으로 바꿔서 다시 만들어줘" |

### 원하는 결과에 가까워지려면

- **무엇을, 어떤 스타일로, 어디에 쓸지** 함께 말합니다. 예: "여행 안내 배너에 쓸 우산, 단순한 벡터 스타일"
- **재질과 빛**을 말하면 품질이 크게 달라집니다. 예: "손으로 만든 유리, 늦은 오후의 낮은 햇빛"
- 가로나 세로 방향, 비워 둘 자리를 말합니다.
- 글자는 넣지 말고 나중에 디자인 도구로 얹습니다. 생성된 글자는 틀리기 쉽습니다.

### 만들어지는 파일

투명 배경 이미지를 `umbrella.png` 로 만들면 이런 파일이 생깁니다.

| 파일 | 내용 |
|---|---|
| `umbrella.png` | 생성된 원본 |
| `umbrella-trim.png` | **최종본.** 배경이 투명하고 여백을 자른 파일 |
| `umbrella-cut.png` | 배경 제거 도구를 거친 경우의 중간 파일 |
| `umbrella-preview.png` | 배경 제거 도구를 거친 경우 원본과 나란히 비교한 그림 |

투명 배경을 요청하지 않으면 `umbrella.png` 하나만 생깁니다.

## 배경 지우기

이미 있는 이미지의 배경만 지울 수도 있습니다. 새로 생성하지 않으므로 ChatGPT 사용 한도를 쓰지 않습니다.
배경 제거는 PC 안에서 처리하지만, Claude가 결과를 확인하려고 이미지를 열어 볼 수 있습니다.

![배경 지우기 전후: 주방 사진에서 파란 주전자만 남긴 결과](docs/images/remove-background.jpg)

*왼쪽 이미지에 이 스킬의 배경 지우기를 실제로 실행한 결과입니다.*

처음 쓸 때 배경 제거 모델(약 170MB)을 한 번 내려받습니다. 배경과 색이 비슷한 부분은 함께 지워질 수 있어, 원본과 비교하는 그림도 만듭니다. 최종본은 이름이 `-trim.png` 로 끝나는 파일입니다.

## 문제가 생기면

| 증상 | 해결 |
|---|---|
| 준비 상태를 확인하고 싶을 때 | `node ~/.claude/skills/make-image/scripts/setup.mjs --check` |
| 로그인이 필요하거나 만료됐다고 나올 때 | `node ~/.claude/skills/make-image/scripts/setup.mjs --login` |
| 배경 제거 도구 설치에 실패할 때 | Python 3.12를 설치하고 `setup.mjs` 를 다시 실행 |
| 호출 한도에 걸렸다고 나올 때 | ChatGPT 계정의 이미지 한도를 다 쓴 것일 수 있습니다. 시간을 두고 다시 요청 |
| 이미지가 없다고 나올 때 | 모델이 막혔을 수 있습니다. "gpt-6-astra 모델로 다시 해줘"라고 요청 |
| 최신 버전으로 바꿀 때 | `git -C ~/.claude/skills/make-image pull` |

<details>
<summary>터미널에서 직접 실행하기</summary>

```bash
cd ~/.claude/skills/make-image

# 요청 내용만 확인 (생성하지 않음)
node scripts/cli.mjs --prompt-file examples/icon.txt --size 1024x1024 --out icon.png --dry-run

# 투명 배경으로 생성 (ChatGPT 사용 한도를 씀)
node scripts/cli.mjs --prompt-file examples/icon.txt --size 1024x1024 --out icon.png --transparent

# 기존 이미지의 배경 지우기
node scripts/cli.mjs --cutout kettle.png --out result.png
```

</details>

## 알고 쓸 것

- **비공식 경로입니다.** OpenAI가 공개 지원하는 API가 아니라 Codex의 내부 경로를 씁니다. 예고 없이 막힐 수 있고, 계정 약관상 문제가 없는지는 확인하지 않았습니다.
- **본인 계정의 사용 한도를 씁니다.**
- **생성할 때 프롬프트와 참조 이미지는 OpenAI로 전송됩니다.** 고객 개인정보나 미공개 자료를 넣지 마세요.
- **생성 파일에서 AI 출처 정보(C2PA)와 메타데이터를 지웁니다.** AI 생성물 표시가 필요한 매체나 심의에는 직접 표기하세요.
- **크기는 보장되지 않습니다.** 정확한 규격이 필요하면 결과를 잘라 씁니다.
- **되는 모델이 바뀝니다.** 기본값은 `gpt-6.1-terra` 이고 `GTI_MODEL` 환경 변수로 바꿉니다.

## 라이선스

MIT. 이미지 생성 도구 [god-tibo-imagen](https://github.com/NomaDamas/god-tibo-imagen) 0.3.1(MIT)을 수정 없이 `vendor/` 에 포함합니다.
README 그림의 원본은 `docs/source/` 에 있고 `docs/source/build.sh` 로 다시 만듭니다.
