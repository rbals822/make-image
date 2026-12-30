# make-image

Claude Code 에서 "이미지 만들어줘"라고 하면 AI 이미지를 실제 PNG 파일로 만들어 주는 스킬입니다.
각자 자기 ChatGPT 계정(Codex 로그인)으로 생성합니다. 이 저장소에는 계정이나 토큰이 들어 있지 않습니다.

## 설치

[Node](https://nodejs.org) 20 이상과 [Python](https://www.python.org/downloads/) 3.9 이상이 있는 상태에서 아래 한 줄을 실행합니다. (Windows 는 Git Bash)

```bash
git clone https://github.com/rbals822/make-image.git ~/.claude/skills/make-image && node ~/.claude/skills/make-image/scripts/setup.mjs
```

이미지 생성 도구 `gti` 는 이 저장소에 들어 있어 따로 설치하지 않습니다. 이 명령이 배경 제거 도구 설치와 ChatGPT 로그인까지 진행합니다.
브라우저가 열리면 본인 ChatGPT 계정으로 로그인하세요. 마지막에 항목이 모두 ✅ 면 끝입니다. Claude Code 를 새로 열면 스킬이 잡힙니다.

- 배경 제거 모델(약 170MB)은 처음 쓸 때 한 번 내려받습니다.
- 로그인이 만료되면: `node ~/.claude/skills/make-image/scripts/setup.mjs --login`
- 스킬 업데이트: `git -C ~/.claude/skills/make-image pull`

## 사용

Claude Code 에 평소 말로 요청합니다.

- "파란 우산 아이콘을 투명 배경 PNG 로 만들어줘"
- "이 제품 사진 배경만 지워줘" (새로 생성하지 않아 사용 한도를 쓰지 않습니다)
- "이 참조 이미지와 비슷한 스타일로 배경 이미지 하나 뽑아줘"

생성 전에 장수, 크기, 프롬프트를 보여주고 승인을 받습니다. 글자가 들어간 완성 배너에는 맞지 않습니다. 글자는 따로 얹으세요.

### 배경 없는 PNG 는 이렇게 만듭니다

1. 프롬프트에 투명 배경 지시문을 붙여 생성합니다.
2. 실제로 투명한지 픽셀을 검사합니다. 투명한 척 체커보드를 그린 이미지가 올 수 있기 때문입니다.
3. 투명하지 않으면 `rembg` 로 배경을 지우고 다시 검사합니다.
4. 여백을 잘라 `-trim.png` 로 저장합니다.

배경과 색이 비슷한 부분은 함께 지워질 수 있어, 배경을 지운 경우 원본과 나란히 비교한 `-preview.png` 도 만듭니다.

## 알고 쓸 것

- **비공식 경로입니다.** `gti` 는 OpenAI 가 공개 지원하는 API 가 아니라 Codex 의 내부 경로를 씁니다. 예고 없이 막힐 수 있고, 계정 약관상 문제가 없는지는 확인하지 않았습니다.
- **본인 계정의 사용 한도를 씁니다.**
- **프롬프트와 참조 이미지는 OpenAI 로 전송됩니다.** 고객 개인정보나 미공개 자료를 넣지 마세요.
- **생성 파일에서 AI 출처 정보(C2PA)와 메타데이터를 지웁니다.** AI 생성물 표시가 필요한 매체나 심의에는 직접 표기하세요.
- **크기는 보장되지 않습니다.** 정확한 규격이 필요하면 결과를 잘라 씁니다.
- **되는 모델이 바뀝니다.** 기본값은 `gpt-6.1-terra` 이고 `GTI_MODEL` 환경 변수로 바꿉니다. `gpt-5.5`(2026-10-19)와 `gpt-6-sol`(2026-11-09)은 그날부터 실패했습니다.

## 라이선스

MIT. 이미지 생성 도구 [god-tibo-imagen](https://github.com/NomaDamas/god-tibo-imagen) 0.3.1(MIT)을 수정 없이 `vendor/` 에 포함합니다.
