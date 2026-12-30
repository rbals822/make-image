#!/usr/bin/env node
/*
Role: 스킬을 쓰는 데 필요한 것을 한 번에 준비한다. 파이썬 도구(Pillow·rembg)를 .venv 에 설치하고 ChatGPT 로그인을 거친 뒤 점검표를 찍는다
Key Features: 파이썬 후보 중 설치가 되는 것을 골라 .venv 생성, requirements.txt 설치, 로그인이 없거나 만료됐으면 npx 로 로그인, --check 는 점검만, --login 은 로그인만
Dependencies: Python 3.9 이상, 인터넷(PyPI, npm). python.mjs, gti.mjs
Notes: 시스템 파이썬에 직접 설치하지 않는다. Homebrew 파이썬은 전역 pip 설치를 막고, 다른 작업의 패키지 버전과 섞이기 때문이다.
       이미지 생성은 하지 않는다. rembg 모델 파일(약 170MB)은 첫 배경 제거 때 내려받는다
*/
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { gtiCommand } from './gti.mjs';
import { forgetPython, resolvePython, skillRoot, venvPython } from './python.mjs';

const venvDir = join(skillRoot, '.venv');
const run = (cmd, args, stdio = 'inherit') => spawnSync(cmd, args, { stdio });

// 새 파이썬에는 onnxruntime 설치 파일이 아직 없을 수 있어, 한 버전에서 실패하면 다음 후보로 넘어간다
function install() {
  const candidates = process.platform === 'win32'
    ? [['py', ['-3.12']], ['py', ['-3.13']], ['py', ['-3']], ['python', []]]
    : [['python3.12', []], ['python3.13', []], ['python3.11', []], ['python3', []]];
  for (const [cmd, pre] of candidates) {
    const probe = spawnSync(cmd, [...pre, '-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)'], { stdio: 'ignore' });
    if (probe.error || probe.status !== 0) continue;
    console.log(`파이썬 ${[cmd, ...pre].join(' ')} 로 설치합니다. 몇 분 걸릴 수 있습니다.`);
    if (run(cmd, [...pre, '-m', 'venv', '--clear', venvDir]).status === 0
      && run(venvPython, ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', '-r', join(skillRoot, 'requirements.txt')]).status === 0) return true;
    console.error('이 파이썬으로는 설치하지 못했습니다. 다른 버전을 찾습니다.');
  }
  // 반쯤 만들어진 환경이 남으면 다음 실행이 그것을 먼저 고르므로 지운다
  rmSync(venvDir, { recursive: true, force: true });
  return false;
}

// 요청 모양만 만들어 보는 dry-run 으로 로그인을 판정한다. 토큰 값은 읽지도 찍지도 않고, 네트워크 요청도 없다
function loginState() {
  const [cmd, args] = gtiCommand(['--provider', 'private-codex', '--prompt', 'login check', '--dry-run']);
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.status !== 0) return 'none';
  return /access token appears expired/.test(r.stdout + r.stderr) ? 'expired' : 'ok';
}

// Codex CLI 를 전역 설치하지 않고 npx 로 로그인만 한다. Windows 의 npx 는 .cmd 라 셸이 필요하고, 명령이 고정 문자열이라 안전하다
const LOGIN = 'npx -y @openai/codex login';
function login() {
  console.log('브라우저가 열리면 본인 ChatGPT 계정으로 로그인하세요.');
  spawnSync(LOGIN, { shell: true, stdio: 'inherit' });
}

const flags = process.argv.slice(2);
const only = flags.includes('--check') || flags.includes('--login');
if (!only && !(resolvePython('PIL') && resolvePython('rembg'))) {
  if (!install()) console.error('파이썬 도구 설치에 실패했습니다. Python 3.12 를 설치한 뒤 다시 실행하세요.');
  forgetPython();
}
if (flags.includes('--login') || (!only && loginState() !== 'ok')) login();

const [gti, gtiArgs] = gtiCommand(['--version']);
const state = loginState();
const checks = [
  ['이미지 생성 도구 gti', run(gti, gtiArgs, 'ignore').status === 0, '저장소를 다시 받으세요'],
  [`ChatGPT 로그인${state === 'expired' ? ' (만료됨)' : ''}`, state === 'ok', 'node scripts/setup.mjs --login'],
  ['투명 검사 도구 Pillow', resolvePython('PIL') !== null, 'node scripts/setup.mjs'],
  ['배경 제거 도구 rembg', resolvePython('rembg') !== null, 'node scripts/setup.mjs'],
];
for (const [name, ok, fix] of checks) console.log(ok ? `✅ ${name}` : `❌ ${name} → ${fix}`);
process.exit(checks.every(c => c[1]) ? 0 : 1);
