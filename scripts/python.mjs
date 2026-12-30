/*
Role: 알파 검사·rembg 폴백이 쓸 파이썬 실행기를 고른다 — Pillow 가 시스템 python3 에 없고 uv 환경에만 있을 수 있다
Key Features: 모듈별 실행기 탐색(스킬 폴더 .venv → python3 → python → uv run python), 결과 캐시, 인자 배열 조립
Dependencies: setup.mjs 가 만든 .venv. 없으면 요구 모듈이 이미 설치된 시스템 파이썬이나 uv 환경
Notes: 실측(2026-09-16) 시스템 python3 에는 Pillow·rembg 둘 다 있고 uv 환경에는 Pillow 만 있다 — 환경이 바뀌면 순서가 뒤집힐 수 있어 모듈 단위로 매번 확인한다
*/
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
export const venvPython = process.platform === 'win32' ? join(skillRoot, '.venv', 'Scripts', 'python.exe') : join(skillRoot, '.venv', 'bin', 'python');

// 후보 순서: setup.mjs 가 설치한 환경이 먼저다. python 은 python3 명령이 없는 Windows 용이다
const CANDIDATES = [
  { label: '.venv', cmd: venvPython, prefix: [] },
  { label: 'python3', cmd: 'python3', prefix: [] },
  { label: 'python', cmd: 'python', prefix: [] },
  { label: 'uv run python', cmd: 'uv', prefix: ['run', 'python'] }
];
const cache = new Map();

// 모듈을 import 할 수 있는 첫 실행기를 돌려준다. 없으면 null — 호출자가 에러 문구를 정한다
export function resolvePython(module) {
  if (cache.has(module)) return cache.get(module);
  let found = null;
  for (const candidate of CANDIDATES) {
    const probe = spawnSync(candidate.cmd, [...candidate.prefix, '-c', `import ${module}`], { stdio: 'ignore', timeout: 60_000 });
    if (!probe.error && probe.status === 0) { found = candidate; break; }
  }
  cache.set(module, found);
  return found;
}

// 설치 직후 다시 찾게 한다. 설치 전에 '없음'으로 기억한 결과를 버린다
export function forgetPython() { cache.clear(); }

// spawn 에 바로 넘길 [cmd, args] — 실행기가 없으면 한국어 에러
export function pythonCommand(module, args) {
  const runner = resolvePython(module);
  if (!runner) throw new Error(`${module} 모듈을 가진 파이썬을 찾지 못했습니다. 스킬 폴더에서 node scripts/setup.mjs 를 실행하세요.`);
  return { cmd: runner.cmd, args: [...runner.prefix, ...args], label: runner.label };
}
