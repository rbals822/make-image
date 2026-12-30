/*
Role: god-tibo-imagen(gti) CLI 래퍼 — 인자 조립, 실패 분류, 단일 이미지 생성 실행
Key Features: 모델 명시(gpt-5.4 기본값 거부 우회), PNG·알파 헤더 검증, 실패 원인 한국어 분류, 생성 직후 C2PA·메타 청크 제거
Dependencies: 함께 담긴 gti 0.3.1 (vendor/god-tibo-imagen, GTI_BIN 으로 교체 가능), ./png-meta.mjs. 인증은 gti 자체가 처리한다 — 이 스킬은 인증 파일을 읽지 않는다
Notes: gti CLI 는 HTTP 400 응답 본문을 stderr 에 쓰지 않는다. 투명 배경은 API background 파라미터(GTI_BACKGROUND)가 아니라 프롬프트 문장으로 요구한다 — 파라미터는 gpt-5.5 에서 400, 프롬프트 경로는 열려 있다 (2026-09-09 A/B 실측). 이 파일을 호출하면 비용이 나간다 — 사용자 승인 뒤에서만 부른다.
*/
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { stripPngMetadataFile } from './png-meta.mjs';
import { fileURLToPath } from 'node:url';

// 함께 담긴 gti 를 node 로 직접 띄운다. 따로 설치한 gti 의 버전이나 수정에 영향받지 않고, Windows 의 .cmd 래퍼 문제도 없다.
// 다른 gti 를 시험할 때만 GTI_BIN 으로 바꾼다
const bundledGti = fileURLToPath(new URL('../vendor/god-tibo-imagen/src/cli/generate.js', import.meta.url));
export function gtiCommand(args) {
  const bin = process.env.GTI_BIN || bundledGti;
  return /\.[cm]?js$/i.test(bin) ? [process.execPath, [bin, ...args]] : [bin, args];
}

// gti 0.3.1 기본 모델 gpt-5.4 는 ChatGPT 계정 Codex 에서 HTTP 400 (model not supported). gpt-5.5 는 2026-09-09 실측 성공했으나
// 2026-10-19 같은 400("'gpt-5.5' model is not supported when using Codex with a ChatGPT account")으로 막혔다 — gpt-6-sol 은 같은 날 200(26초).
// 2026-11-09 부터 sol 계열(gpt-6-sol·gpt-6.1-sol)은 HTTP 200 뒤 생성 단계에서 실패한다(이미지 모델이 complexity 를 거부, 요청 쪽 우회 없음).
// 같은 날 gpt-6.1-terra·gpt-6-astra·gpt-5.6-sol 은 성공해 gpt-6.1-terra 로 바꿨다. 실패 분류가 "생성 이미지가 없습니다"면 이 경우를 의심한다.
// 400 본문은 gti --debug --debug-dir <dir> 의 response.json 에 남는다.
// ⚠️ 2026-07-13 관측은 반대로 "에러 없이
// 다른 모델로 생성"이었다 — 둘 중 무엇이 지금 맞는지는 생성 없이 확인할 수 없다(needs verification). 어느 쪽이든 --model 을 늘 넘긴다.
export const defaultModel = process.env.GTI_MODEL || 'gpt-6.1-terra';
export const sizes = ['auto', '1024x1024', '1536x1024', '1024x1536', '2048x2048', '2048x1152', '3840x2160', '2160x3840'];

// gti 인자 배열 — 셸을 거치지 않으므로 프롬프트가 명령으로 해석될 여지가 없다
export function generationArgs({ prompt, size = '1024x1024', references = [], output, model = defaultModel }) {
  if (!sizes.includes(size)) throw new Error(`지원하지 않는 크기입니다: ${size}`);
  return ['--provider', 'private-codex', '--model', model, '--prompt', prompt, '--size', size,
    '--output', output, ...references.flatMap(path => ['--image', path])];
}

// stderr 를 근거로 실패 원인을 분류한다 — 인증 문제로 단정하지 않는다
export function failureMessage(stderr, code) {
  const status = stderr.match(/(?:HTTP|status(?: code)?)\s*[:=]?\s*(4\d\d|5\d\d)/i)?.[1];
  let reason = '원인을 확인하지 못했습니다. 인증 문제로 단정하지 않습니다.';
  if (/model[^\n]*(?:not supported|unsupported|not found|does not exist)|(?:unsupported|not supported)[^\n]*model/i.test(stderr)) reason = '요청한 모델을 백엔드가 지원하지 않습니다.';
  else if (/\b(?:401|403)\b|unauthorized|authentication failed|token[^\n]*(?:expired|invalid)/i.test(stderr)) reason = 'GTI 백엔드가 인증 또는 접근을 거부했습니다. 로그인이 만료됐을 수 있으니 node scripts/setup.mjs --login 으로 다시 로그인하세요.';
  else if (/\b429\b|rate.limit/i.test(stderr)) reason = 'GTI 호출 한도에 도달했습니다.';
  else if (/fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network/i.test(stderr)) reason = 'GTI 백엔드 네트워크 연결에 실패했습니다.';
  else if (/no image|image[^\n]*(?:not found|not generated)|without[^\n]*image/i.test(stderr)) reason = `백엔드 응답에 생성 이미지가 없습니다. 모델(GTI_MODEL, 현재 ${defaultModel})이 이미지 생성을 거부했을 수 있습니다.`;
  // 400 본문은 stderr 에 없다 — 실측상 주원인이 모델 미지원이라 설정 확인을 안내
  else if (status === '400') reason = `백엔드가 요청을 거부했습니다. 모델(GTI_MODEL, 현재 ${defaultModel})과 크기 설정을 확인하세요.`;
  return `GTI 생성 실패 (종료 코드 ${code}${status ? `, HTTP ${status}` : ''}). ${reason}`;
}

// PNG 시그니처와 IHDR 색상 타입으로 알파 채널 유무를 판정한다 — 컷아웃 에셋 검증용
export function inspectPng(bytes) {
  const isPng = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (!isPng) return { isPng: false };
  const colorType = bytes[25];
  return { isPng: true, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), hasAlpha: colorType === 4 || colorType === 6 };
}

// gti stdout 의 구조화 JSON 에서 httpStatus 를 읽는다 — 판정에는 쓰지 않는 정보다(종료 0 이면 이미 2xx).
// JSON 앞뒤에 다른 텍스트가 붙어도 첫 '{' ~ 마지막 '}' 만 본다. 못 읽으면 null
export function parseHttpStatus(stdout) {
  const start = stdout.indexOf('{'), end = stdout.lastIndexOf('}');
  if (start === -1 || end < start) return null;
  try { return JSON.parse(stdout.slice(start, end + 1)).httpStatus ?? null; } catch { return null; }
}

// gti 를 한 번 실행하고 결과 PNG 정보를 돌려준다. GTI_BACKGROUND 는 보내지 않는다 — 투명은 프롬프트(guards.mjs TRANSPARENT_BACKGROUND_GUARD)로 요구하고 결과 알파는 alpha.mjs 로 실측한다
export async function generate(input, { timeoutMs = 600_000 } = {}) {
  let stdout = '';
  await new Promise((resolve, reject) => {
    const { GTI_BACKGROUND: _dropped, ...env } = process.env;
    const [cmd, argv] = gtiCommand(generationArgs(input));
    const child = spawn(cmd, argv, { shell: false, stdio: ['ignore', 'pipe', 'pipe'], env });
    let stderr = '';
    // revisedPrompt 가 길어도 메모리가 불지 않게 앞 64KB 만 받는다 — httpStatus 는 JSON 앞쪽에 있다
    child.stdout.on('data', chunk => { if (stdout.length < 65_536) stdout += chunk.toString(); });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-16000); });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    child.once('error', error => { clearTimeout(timer); reject(new Error(error.code === 'ENOENT' ? 'GTI 실행 파일을 찾지 못했습니다. GTI_BIN 을 지정했다면 경로를 확인하세요.' : 'GTI를 실행하지 못했습니다.')); });
    child.once('close', code => {
      clearTimeout(timer);
      if (timedOut) reject(new Error(`생성 제한 시간 ${Math.round(timeoutMs / 60000)}분을 초과했습니다. 자동 재시도하지 않았습니다.`));
      else if (code !== 0) reject(new Error(failureMessage(stderr, code)));
      else resolve();
    });
  });
  const info = inspectPng(await readFile(input.output));
  if (!info.isPng) throw new Error('GTI가 유효한 PNG를 저장하지 않았습니다.');
  // 생성본에 붙는 C2PA(caBX)·메타 청크를 저장 직후 뺀다 — 합성·재저장을 거치지 않고 원본을 그대로 쓰는 경로도 깨끗하게. 픽셀은 그대로
  let strippedChunks;
  try {
    strippedChunks = stripPngMetadataFile(input.output);
  } catch (error) {
    throw new Error(`생성 PNG 메타데이터 제거에 실패했습니다: ${error.message}`);
  }
  return { ...info, httpStatus: parseHttpStatus(stdout), strippedChunks };
}
