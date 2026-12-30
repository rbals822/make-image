/*
Role: PNG 를 진짜 투명 배경으로 완성한다. 알파 실측 → 합격이면 트리밍, 불합격이면 rembg 배경 제거 → 재검사
Key Features: 원본 보존(-cut.png·-trim.png 별도 저장), 불합격 사유 반환, rembg 를 탔으면 어두운 배경 미리보기(-preview.png) 저장
Dependencies: alpha.mjs, cutout.mjs (Pillow, rembg. setup.mjs 가 설치)
Notes: gti 만으로는 투명이 보장되지 않는다. 투명한 척 체커보드를 그린 불투명 PNG 가 올 수 있고 눈으로는 구분되지 않는다.
       rembg 는 배경과 색이 비슷한 부분을 지울 수 있다(2026-10-20 관측). 그래서 미리보기로 원본과 비교하게 한다
*/
import { inspectAlpha, judgeAlpha, previewOnDark } from './alpha.mjs';
import { cutout } from './cutout.mjs';

const suffix = (file, tail) => file.replace(/\.png$/i, '') + tail;

// 한 파일을 검사하고, 합격이면 여백을 잘라 trimTo 에 저장한다. 불합격본은 트리밍하지 않는다
async function judge(file, trimTo, limits) {
  const verdict = judgeAlpha(await inspectAlpha(file), limits);
  if (verdict.ok) await inspectAlpha(file, { trimTo });
  return verdict;
}

// base 는 결과 파일 이름의 기준이다. forceCutout 은 이미 있는 불투명 이미지용으로 첫 검사를 건너뛴다
export async function finishTransparent(input, { base = input, forceCutout = false } = {}) {
  const trimmed = suffix(base, '-trim.png');
  let reasons = [];
  if (!forceCutout) {
    const direct = await judge(input, trimmed);
    if (direct.ok) return { ok: true, via: 'direct', file: trimmed, reasons };
    reasons = direct.reasons;
  }
  const cut = suffix(base, '-cut.png');
  const removed = await cutout(input, cut);
  if (!removed.ok) return { ok: false, via: 'rembg', file: '', reasons: [...reasons, removed.error] };
  const preview = suffix(base, '-preview.png');
  await previewOnDark([input, cut], preview);
  // 사용자가 준 사진은 피사체가 가장자리에 닿아 있을 수 있다. 여백 기준은 새로 생성한 그림에만 건다
  const after = await judge(cut, trimmed, forceCutout ? { minMargin: 0 } : undefined);
  return { ok: after.ok, via: 'rembg', file: after.ok ? trimmed : '', preview, reasons: after.ok ? reasons : [...reasons, ...after.reasons.map(r => `배경 제거 뒤: ${r}`)] };
}
