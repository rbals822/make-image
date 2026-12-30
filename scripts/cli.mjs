#!/usr/bin/env node
/*
Role: 이미지 생성 전송(gti.mjs)의 셸 진입점 — 어느 레포에서든 bash 로 한 장을 생성할 때 부른다
Key Features: 프롬프트 파일 읽기(끝 개행 제거), 종료 코드 0 + PNG 시그니처 판정, stdout 한 줄(`<label> savedPath=… httpStatus=…`),
  실패 사유 한국어 분류를 stderr 로, --dry-run 은 gti 의 요청 형태 출력을 그대로 통과(네트워크 요청 없음)
  --transparent 는 투명 지시문 추가 → 생성 → 알파 검사 → 필요하면 rembg 까지 한 번에, --cutout 은 이미 있는 이미지의 배경만 제거(생성 없음)
Dependencies: gti.mjs, transparent.mjs, gti 바이너리(PATH 또는 GTI_BIN)
Notes: 사용법 node ~/.claude/skills/make-image/scripts/cli.mjs --prompt-file <path> --size <WxH> --out <png> [--image <path>]... [--model <id>] [--label <NN>] [--transparent] [--dry-run]
       또는 cli.mjs --cutout <image> --out <png>
       종료 코드 0 성공 / 5 생성 실패 / 6 이미지는 있으나 투명 배경 실패 / 2 인자 오류. ⚠️ --dry-run 없이 부르면 비용이 나간다 — 사용자 승인 뒤에서만.
       stderr 를 stdout 에 합치지 않는다 — "JSON 앞에 다른 텍스트"(2026-09-18)는 gti 경고(stderr)를 `2>&1` 로 합친 탓이었다
*/
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { generate, generationArgs, gtiCommand, defaultModel, sizes } from './gti.mjs';
import { TRANSPARENT_BACKGROUND_GUARD } from './guards.mjs';
import { resolvePython } from './python.mjs';
import { finishTransparent } from './transparent.mjs';

const USAGE = '사용법: cli.mjs --prompt-file <path> --size <WxH> --out <png> [--image <path>]... [--model <id>] [--label <NN>] [--transparent] [--dry-run]\n        cli.mjs --cutout <image> --out <png>';

// --key value 형식만 받는다. --image 만 반복 허용, 나머지 중복·모르는 옵션은 오류 — 오타로 유료 생성이 도는 것을 막는다
function parseArgs(argv) {
  const args = { image: [] };
  const single = ['prompt-file', 'size', 'out', 'model', 'label', 'cutout'];
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].startsWith('--') ? argv[i].slice(2) : '';
    if (key === 'dry-run') { args.dryRun = true; continue; }
    if (key === 'transparent') { args.transparent = true; continue; }
    if (key !== 'image' && (!single.includes(key) || Object.hasOwn(args, key))) throw new Error(`알 수 없거나 중복된 옵션: ${argv[i]}\n${USAGE}`);
    const value = argv[++i];
    if (!value || value.startsWith('--')) throw new Error(`--${key} 값이 필요합니다.`);
    if (key === 'image') args.image.push(value); else args[key] = value;
  }
  if (args.cutout) {
    if (!args.out || args['prompt-file'] || args.size || args.model || args.image.length || args.transparent || args.dryRun) throw new Error(`--cutout 은 --out 과만 함께 씁니다.\n${USAGE}`);
    return args;
  }
  for (const key of ['prompt-file', 'size', 'out']) if (!args[key]) throw new Error(`--${key} 가 필요합니다.\n${USAGE}`);
  if (!sizes.includes(args.size)) throw new Error(`지원하지 않는 크기입니다: ${args.size}`);
  return args;
}

// 투명 처리 결과를 알리고 종료 코드를 정한다. rembg 를 탔으면 훼손 여부를 사람이나 Claude 가 미리보기로 확인해야 한다
function reportTransparent(result) {
  console.log(`transparent=${result.ok ? 'ok' : 'failed'} via=${result.via} file=${result.file}${result.preview ? ` preview=${result.preview}` : ''}`);
  if (result.reasons.length) console.error(`${result.ok ? '직접 생성본은 투명 검사에 불합격해 배경을 제거했습니다' : '투명 배경을 만들지 못했습니다'}: ${result.reasons.join(' / ')}`);
  return result.ok ? 0 : 6;
}

let args, prompt;
try {
  args = parseArgs(process.argv.slice(2));
  if (args.cutout) {
    process.exit(reportTransparent(await finishTransparent(args.cutout, { base: args.out, forceCutout: true })));
  }
  // 프롬프트 파일은 끝에 개행이 붙어 저장된다 — 종전 bash `$(cat …)` 가 끝 개행을 지웠으므로 같은 바이트를 넘기려고 지운다
  prompt = (await readFile(args['prompt-file'], 'utf8')).replace(/\n+$/, '');
  if (!prompt.trim()) throw new Error(`프롬프트 파일이 비어 있습니다: ${args['prompt-file']}`);
  if (args.transparent) prompt += `\n${TRANSPARENT_BACKGROUND_GUARD}`;
} catch (error) { console.error(error.message); process.exit(2); }

const input = { prompt, size: args.size, references: args.image, output: args.out, model: args.model || defaultModel };
const label = args.label ? `${args.label} ` : '';

if (args.dryRun) {
  // gti 의 요청 형태 JSON 을 그대로 흘린다 — 이관 전후 실제 요청 비교용. 인증 파일은 gti 가 읽는다(값은 가려서 찍는다)
  const [cmd, argv] = gtiCommand([...generationArgs(input), '--dry-run']);
  const r = spawnSync(cmd, argv, { stdio: ['ignore', 'inherit', 'inherit'] });
  // inherit 라 실행 파일이 없으면 아무것도 안 찍힌다. 처음 쓰는 사람이 설치 문제임을 알 수 있게 알린다
  if (r.error) console.error(`gti 를 실행하지 못했습니다(${r.error.code}). 설치: npm install -g god-tibo-imagen@0.3.1, PATH 밖이면 GTI_BIN 지정`);
  process.exit(r.status === 0 ? 0 : 5);
}

// 도구가 없는 채로 생성하면 사용 한도만 쓰고 투명 처리를 못 하므로 먼저 멈춘다
if (args.transparent && !(resolvePython('PIL') && resolvePython('rembg'))) {
  console.error('투명 배경에 필요한 도구(Pillow, rembg)가 없어 생성하지 않았습니다. 스킬 폴더에서 node scripts/setup.mjs 를 실행하세요.');
  process.exit(2);
}

try {
  const info = await generate(input);
  console.log(`${label}savedPath=${args.out} httpStatus=${info.httpStatus ?? ''}`);
} catch (error) {
  console.log(`${label}savedPath= httpStatus=`);
  console.error(error.message);
  process.exit(5);
}

if (args.transparent) {
  try { process.exitCode = reportTransparent(await finishTransparent(args.out)); }
  catch (error) { console.error(error.message); process.exitCode = 6; }
}
