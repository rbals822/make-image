/*
Role: gti 실행 대상 결정 — GTI_BIN, 아니면 PATH 의 gti. Windows 에서는 npm 래퍼(gti.cmd)가 실행할 JS 진입 파일을 찾아 node 로 띄우게 한다
Key Features: GTI_BIN 우선(.js/.mjs/.cjs 는 node 로) · win32 가 아니면 'gti' 그대로 · win32 는 PATH×PATHEXT 순서로 첫 gti 를 찾아
  .exe/.com 은 그대로, .cmd/.bat 는 npm cmd-shim 본문의 `"%dp0%\…\x.js" %*` 를 읽어 그 JS 로 · 못 찾거나 못 읽으면 'gti'(기존 ENOENT 오류로 끝난다)
Dependencies: node 내장 fs·path(path.win32 — Mac 에서도 Windows 경로를 같은 규칙으로 다루려고)
Notes: 플랫폼·환경·파일 접근을 인자로 받는 순수 함수라 Mac 에서 Windows 경우를 시험할 수 있다.
  cwd 는 보지 않는다 — cmd.exe 는 cwd 를 먼저 보지만, 작업 폴더의 gti.cmd·node_modules 가 사람이 설치한 gti 를 가로채면 안 된다. 상대 PATH 항목도 같은 이유로 건너뛴다.
  래퍼 본문의 경로가 래퍼 폴더 밖(`..`)을 가리키면 거부한다 — npm 전역 설치는 <prefix>\gti.cmd → <prefix>\node_modules\… 라 밖을 가리킬 일이 없고,
  해석이 어긋났을 때 엉뚱한 파일을 node 로 돌리느니 기존 오류로 멈추는 편이 낫다(yarn v1·프로젝트 node_modules\.bin 래퍼는 그래서 지원 밖, GTI_BIN 으로 지정).
  첫 번째로 잡힌 gti 를 못 읽으면 PATH 뒤쪽을 더 찾지 않는다 — 사람이 쳤을 때 돌 그 gti 가 아닌 다른 것을 조용히 실행하지 않으려고
*/
import { readFileSync, statSync } from 'node:fs';
import { win32 } from 'node:path';

const DEFAULT_PATHEXT = '.COM;.EXE;.BAT;.CMD';
const MAX_SHIM_BYTES = 64 * 1024;

// 실제 파일 접근 — 시험은 같은 모양의 가짜를 넘긴다
const realFs = {
  isFile(p) { try { return statSync(p).isFile(); } catch { return false; } },
  readText(p) {
    try { return statSync(p).size > MAX_SHIM_BYTES ? null : readFileSync(p, 'utf8'); } catch { return null; }
  },
};

// Windows 환경 변수 이름은 대소문자를 가리지 않는다(Path·PATH) — 주입한 일반 객체에서도 같게 찾으려고
function envValue(env, name) {
  const key = Object.keys(env).find(k => k.toUpperCase() === name);
  return key === undefined ? undefined : env[key];
}

// PATH 를 ; 로 자르되 따옴표 안의 ; 는 경로 일부로 본다(Windows 는 "C:\a;b" 항목을 허용한다). 빈 항목은 버린다
export function splitWindowsPath(value) {
  const out = [];
  let cur = '', quoted = false;
  for (const ch of value) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ';' && !quoted) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map(s => s.trim()).filter(Boolean);
}

// 드라이브 절대경로(C:\…) 또는 UNC(\\server\share) 만 — 상대·드라이브 상대(\foo, C:foo) 항목은 cwd 에 따라 달라져서 뺀다
function isAnchoredDir(dir) {
  return /^[A-Za-z]:[\\/]/.test(dir) || /^\\\\[^\\]+\\[^\\]+/.test(dir);
}

// npm cmd-shim 래퍼가 node 로 실행할 JS 의 절대경로. 확신할 수 없으면 null
// 근거: npm cmd-shim lib/index.js — `#!/usr/bin/env node` 대상이면 `"%_prog%"  "%dp0%\<상대경로>" %*` 한 줄을 쓰고 _prog 는 node 또는 %dp0%\node.exe.
// 구형·pnpm 형식의 `"%~dp0\…" %*` 도 같은 꼴이라 받는다. shebang 인자(node --flag)가 끼면 그 인자를 재현하지 못하므로 거부한다
export function shimTarget(shimPath, text) {
  const dir = win32.dirname(shimPath);
  const exec = /(?:"%_prog%"|"(?:%dp0%|%~dp0)\\node\.exe"|\bnode(?:\.exe)?)[ \t]+"(?:%dp0%|%~dp0)\\([^"%\r\n]+)"[ \t]+%\*/gi;
  const targets = new Map(); // 소문자 키 — Windows 경로는 대소문자를 가리지 않는다
  let usesProg = false;
  for (const m of text.matchAll(exec)) {
    if (m[0].toLowerCase().startsWith('"%_prog%"')) usesProg = true;
    const rel = m[1];
    if (!/\.[cm]?js$/i.test(rel) || win32.isAbsolute(rel) || rel.includes(':')) return null;
    const abs = win32.resolve(dir, rel);
    const back = win32.relative(dir, abs);
    // 래퍼 폴더 밖이면 거부(파일 헤더 Notes)
    if (!back || back === '..' || back.startsWith('..\\') || win32.isAbsolute(back)) return null;
    targets.set(abs.toLowerCase(), abs);
  }
  // 줄마다 다른 JS 를 가리키면 어느 쪽이 돌지 확신할 수 없다
  if (targets.size !== 1) return null;
  // %_prog% 로 실행하면 그 값이 node 일 때만 — bash·deno 같은 다른 실행기를 node 로 바꿔 돌리지 않는다
  if (usesProg) {
    const progs = [...text.matchAll(/SET\s+"_prog=([^"\r\n]*)"/gi)].map(m => m[1]);
    if (progs.length === 0 || !progs.every(p => /^(?:node|(?:%dp0%|%~dp0)\\node\.exe)$/i.test(p))) return null;
  }
  return [...targets.values()][0];
}

// [실행 파일, 앞에 붙일 인자] — gtiCommand 가 뒤에 gti 인자를 붙인다
export function resolveGti({ platform = process.platform, env = process.env, fs = realFs, execPath = process.execPath } = {}) {
  const bin = env.GTI_BIN;
  if (bin) return /\.[cm]?js$/i.test(bin) ? [execPath, [bin]] : [bin, []];
  if (platform !== 'win32') return ['gti', []];
  return findWindowsGti(env, fs, execPath) ?? ['gti', []];
}

// cmd.exe 와 같은 순서(PATH 항목마다 PATHEXT 순)로 첫 gti 를 찾는다. 첫 후보를 못 쓰면 null — 뒤쪽 후보로 넘어가지 않는다
function findWindowsGti(env, fs, execPath) {
  const exts = (envValue(env, 'PATHEXT') || DEFAULT_PATHEXT).split(';').map(e => e.trim()).filter(e => /^\.[^.\\/:]+$/.test(e));
  for (const dir of splitWindowsPath(envValue(env, 'PATH') || '')) {
    if (!isAnchoredDir(dir)) continue;
    for (const ext of exts) {
      const file = win32.join(dir, `gti${ext}`);
      if (!fs.isFile(file)) continue;
      const kind = ext.toLowerCase();
      if (kind === '.exe' || kind === '.com') return [file, []];
      if (kind !== '.cmd' && kind !== '.bat') return null;
      const text = fs.readText(file);
      const js = text == null ? null : shimTarget(file, text);
      return js && fs.isFile(js) ? [execPath, [js]] : null;
    }
  }
  return null;
}
