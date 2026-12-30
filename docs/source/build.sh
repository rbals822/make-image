#!/usr/bin/env bash
# Role: README 그림 3장을 다시 만든다. 실제 --cutout 실행 → figures.html 캡처 → JPEG 저장
# Dependencies: Google Chrome(CHROME 으로 경로 지정 가능), Pretendard 글꼴, macOS sips, setup.mjs 로 설치한 rembg
# Notes: 이미지를 새로 생성하지 않는다. photos/ 의 생성본을 쓴다. kettle-out*.png 는 중간 파일이라 저장소에 넣지 않는다
set -euo pipefail
cd "$(dirname "$0")"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
shot() {
  "$CHROME" --headless --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=2 \
    --window-size="$2" --screenshot="$tmp/$1.png" "file://$PWD/figures.html?f=$1" 2>/dev/null
  sips -s format jpeg -s formatOptions 88 "$tmp/$1.png" --out "../images/$3.jpg" >/dev/null
}
node ../../scripts/cli.mjs --cutout photos/kettle.jpg --out kettle-out.png
shot hero 880,495 hero
shot flow 880,520 how-to-use
shot cutout 880,440 remove-background
