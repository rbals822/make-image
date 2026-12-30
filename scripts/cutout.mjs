/*
Role: 알파가 안 온 생성 PNG 의 배경을 rembg 로 제거한다 — 투명 직생성의 대체가 아니라 폴백
Key Features: rembg 를 가진 파이썬 실행기 자동 선택, 실패·미설치를 error 로 반환(예외를 던지지 않는다)
Dependencies: python.mjs, rembg (setup.mjs 가 설치)
Notes: 결과는 호출자가 정한 별도 파일에 쓴다.
*/
import { spawn } from 'node:child_process';
import { resolvePython } from './python.mjs';

// 알파가 안 왔을 때 rembg 로 배경을 제거한다 — 결과는 별도 파일(-cut.png). 투명 생성의 대체가 아니라 폴백.
// rembg 가 어느 실행기에도 없으면 그 사실을 error 로 돌려주고 호출자가 failed 로 남긴다 — 조용히 건너뛰지 않는다
export function cutout(input, output) {
  const runner = resolvePython('rembg');
  if (!runner) return Promise.resolve({ ok: false, error: '배경 제거 도구 rembg 가 없습니다. 스킬 폴더에서 node scripts/setup.mjs 를 실행하세요.' });
  return new Promise(resolve => {
    const py = spawn(runner.cmd, [...runner.prefix, '-c', 'import sys\nfrom rembg import remove\nopen(sys.argv[2],"wb").write(remove(open(sys.argv[1],"rb").read()))', input, output], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = ''; py.stderr.on('data', c => { err += c; });
    py.on('close', code => resolve(code === 0 ? { ok: true } : { ok: false, error: err.slice(-400) || 'rembg 실행 실패' }));
    py.on('error', () => resolve({ ok: false, error: `파이썬 실행기(${runner.label})를 실행하지 못했습니다.` }));
  });
}
