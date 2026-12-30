#!/usr/bin/env bash
# Role: README 그림 3장을 다시 만든다. 예시 그림 렌더 → 실제 --cutout 실행 → 캡처
# Dependencies: Google Chrome(CHROME 으로 경로 지정 가능), Pretendard 글꼴, setup.mjs 로 설치한 rembg
# Notes: mug*.png 는 매번 새로 만드는 중간 파일이라 저장소에 넣지 않는다
set -euo pipefail
cd "$(dirname "$0")"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
shot() { "$CHROME" --headless --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor="$4" --window-size="$2" --screenshot="$3" "file://$PWD/$1" 2>/dev/null; }
shot sample.html 900,900 "$PWD/mug.png" 1
node ../../scripts/cli.mjs --cutout mug.png --out mug-out.png
shot "figures.html?f=hero" 880,400 "$PWD/../images/hero.png" 2
shot "figures.html?f=flow" 880,592 "$PWD/../images/how-to-use.png" 2
shot "figures.html?f=cutout" 880,480 "$PWD/../images/remove-background.png" 2
