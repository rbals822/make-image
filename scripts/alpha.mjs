/*
Role: 생성 PNG 의 알파를 실측 검증하고 알파 bbox 로 트리밍한다 — 체커보드가 그려진 불투명 PNG 와 진짜 투명 PNG 는 눈으로 구분되지 않는다
Key Features: RGBA·알파 extrema·네 모서리·완전투명 비율·bbox 측정, 트리밍 파일(-trim.png) 생성, 합격 판정
Dependencies: Pillow (setup.mjs 가 설치, 실행기는 python.mjs 가 고른다)
Notes: 디자인 도구는 투명 여백까지 크기로 치므로 배치에는 트리밍본을 쓴다. 판정 기준(알파 최소 0·최대 250 이상·모서리 0·투명 비율 ≥ 0.1·여백 ≥ 8px)은 실제 생성본을 재서 정했다.
*/
import { spawn } from 'node:child_process';
import { pythonCommand } from './python.mjs';

// Pillow 로 알파 통계를 뽑고, 출력 경로가 있으면 bbox+pad 로 잘라 저장한다
const PY = `
import sys, json
from PIL import Image
im = Image.open(sys.argv[1]); out = sys.argv[2]; pad = int(sys.argv[3]); threshold = int(sys.argv[4])
r = {"mode": im.mode, "width": im.width, "height": im.height, "hasAlpha": im.mode == "RGBA"}
if im.mode != "RGBA":
    print(json.dumps(r)); sys.exit(0)
a = im.getchannel("A"); w, h = im.size
r["alphaExtrema"] = list(a.getextrema())
r["corners"] = [a.getpixel(p) for p in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]]
r["transparentRatio"] = round(a.histogram()[0] / (w * h), 3)
bbox = a.getbbox(); r["bbox"] = list(bbox) if bbox else None
content = a.point(lambda v: 255 if v > threshold else 0).getbbox()
r["contentBbox"] = list(content) if content else None
r["alphaThreshold"] = threshold
if out and content:
    box = (max(0, content[0] - pad), max(0, content[1] - pad), min(w, content[2] + pad), min(h, content[3] + pad))
    im.crop(box).save(out)
    r["trim"] = {"file": out, "width": box[2] - box[0], "height": box[3] - box[1]}
print(json.dumps(r))
`;

// 파이썬 코드를 돌려 stdout 을 돌려준다
function runPython(args) {
  return new Promise((resolve, reject) => {
    let command;
    try { command = pythonCommand('PIL', args); } catch (error) { return reject(error); }
    const py = spawn(command.cmd, command.args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    py.stdout.on('data', c => { out += c; }); py.stderr.on('data', c => { err += c; });
    py.on('error', () => reject(new Error(`파이썬 실행기(${command.label})를 실행하지 못했습니다.`)));
    py.on('close', code => code === 0 ? resolve(out) : reject(new Error(`알파 검사 실패: ${err.trim().slice(-300) || '원인 미상'}`)));
  });
}

const PREVIEW_PY = `
import sys
from PIL import Image
ims = [Image.open(p).convert("RGBA") for p in sys.argv[2:]]
out = Image.new("RGBA", (sum(i.width for i in ims), max(i.height for i in ims)), (40, 40, 48, 255))
x = 0
for i in ims:
    out.alpha_composite(i, (x, 0)); x += i.width
out.convert("RGB").save(sys.argv[1])
`;

// 여러 PNG 를 어두운 배경 위에 나란히 놓는다. 투명 영역 밑의 색 잔여를 배경으로 오해하지 않고 비교하려고
export async function previewOnDark(files, output) {
  await runPython(['-c', PREVIEW_PY, output, ...files]);
}

// PNG 알파 실측. trimTo 를 주면 알파 bbox 로 잘라 별도 저장한다
export function inspectAlpha(file, { trimTo = '', pad = 8, alphaThreshold = 16 } = {}) {
  if (!Number.isInteger(pad) || pad < 0 || !Number.isInteger(alphaThreshold) || alphaThreshold < 0 || alphaThreshold > 254) throw new Error('pad 또는 alphaThreshold 값이 유효하지 않습니다.');
  return runPython(['-c', PY, file, trimTo, String(pad), String(alphaThreshold)]).then(out => {
    try { return JSON.parse(out); } catch { throw new Error('알파 검사 출력을 해석하지 못했습니다.'); }
  });
}

// 진짜 투명 컷아웃인지 판정 — 알파 채널 존재만으로는 부족하다 (extrema (255,255) 는 전부 불투명)
export function judgeAlpha(info, { minTransparentRatio = 0.1, minMargin = 8, minOpaque = 250 } = {}) {
  const reasons = [];
  if (!info.hasAlpha) reasons.push(`알파 채널 없음 (mode ${info.mode})`);
  else {
    const [lo, hi] = info.alphaExtrema;
    // 255 를 요구하면 안 된다. gpt-6.1-terra 는 멀쩡한 그림의 최대 알파가 254 로 오기도 하고, 불합격시키면 rembg 가 돌아 그림을 훼손한다(2026-12-30 우산 손잡이)
    if (lo !== 0 || hi < minOpaque) reasons.push(`알파 범위 (${lo},${hi}) — 완전투명·완전불투명이 함께 있어야 함`);
    if (info.corners.some(v => v !== 0)) reasons.push(`모서리 알파 ${info.corners.join(',')} — 배경이 뚫리지 않음`);
    if (info.transparentRatio < minTransparentRatio) reasons.push(`완전투명 비율 ${info.transparentRatio} — 배경이 투명이 아니거나 오브젝트가 캔버스를 꽉 채움`);
    const bbox = info.contentBbox ?? info.bbox;
    if (!Array.isArray(bbox) || bbox.length !== 4 || !Number.isFinite(info.width) || !Number.isFinite(info.height)) reasons.push('오브젝트 bbox·크기 실측 정보가 없습니다.');
    else if (Math.min(bbox[0], bbox[1], info.width - bbox[2], info.height - bbox[3]) < minMargin) reasons.push(`오브젝트가 캔버스 변에 닿거나 안전 여백 ${minMargin}px가 부족합니다.`);
  }
  return { ok: reasons.length === 0, reasons };
}
