/*
Role: 이미지 생성 프롬프트의 공용 투명 배경 문구 — 투명 직생성을 쓰는 호출이 모두 같은 문장을 쓰게 한다
Key Features: TRANSPARENT_BACKGROUND_GUARD (3중 투명 지시 + checkerboard 금지)
Dependencies: 없음
Notes: 문자열을 바꾸면 이 문구를 쓰는 모든 호출의 최종 프롬프트가 함께 바뀐다 — 바꾸기 전 dry-run 으로 영향 확인.
*/

// gti 에 프롬프트 문장으로 투명을 요구한다(API background 파라미터는 400). 투명 지시를 3중으로 넣고 checkerboard 를 Avoid 에 명시해야 "투명"을 체커보드 무늬 불투명 이미지로 오해하지 않는다 (2026-09-09 실측)
export const TRANSPARENT_BACKGROUND_GUARD = 'Scene/backdrop: fully transparent background, output as a PNG with a real alpha channel. Constraints: transparent background with preserved alpha, isolated object only, no ground plane, no tabletop, no scenery, no backdrop, no cast shadow outside the object. Avoid: white background, gray background, colored background, gradient background, checkerboard pattern, drop shadow, reflections, extra objects';
