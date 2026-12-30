/*
Role: 생성 PNG 에서 출처·메타데이터 청크(C2PA `caBX`·XMP/텍스트·EXIF·시각)를 바이트 단위로 걷어낸다 — 픽셀은 건드리지 않는다
Key Features: 화이트리스트 방식(렌더에 쓰이는 청크만 남김), 청크는 CRC 째 그대로 복사, 이미 깨끗하면 파일을 다시 쓰지 않음
Dependencies: node:fs
Notes: 생성 모델(gti → OpenAI 이미지)이 C2PA 매니페스트를 `caBX` 청크로 붙인다(2026-10-01 실측, 9장 전부).
  gti.mjs 가 생성 직후 이 함수를 부른다. 블랙리스트가 아니라 화이트리스트인 이유 — 메타 청크 이름은 표준 밖에서도 계속 생기는데,
  렌더에 필요한 청크 목록은 PNG 규격으로 닫혀 있다.

*/
import { readFileSync, writeFileSync } from 'node:fs';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// 디코딩·색 재현·애니메이션(APNG)에 쓰이는 청크만 남긴다 — 나머지(caBX·tEXt·zTXt·iTXt·eXIf·tIME 등)는 모두 메타데이터
const KEEP = new Set([
  'IHDR', 'PLTE', 'IDAT', 'IEND',
  'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'pHYs', 'cICP', 'mDCV', 'cLLI',
  'acTL', 'fcTL', 'fdAT',
]);

/** PNG 바이트에서 메타 청크를 뺀 바이트와 뺀 청크 이름 목록을 돌려준다. PNG 가 아니거나 청크가 깨졌으면 throw. */
export function stripPngMetadata(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('PNG 시그니처가 아닙니다');
  const kept = [SIGNATURE];
  const removed = [];
  let i = 8;
  let sawEnd = false;
  while (i < buf.length) {
    if (i + 12 > buf.length) throw new Error(`청크 헤더가 잘렸습니다 (offset ${i})`);
    const len = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    const end = i + 12 + len;
    if (end > buf.length) throw new Error(`${type} 청크 길이가 파일을 넘습니다 (offset ${i})`);
    if (KEEP.has(type)) kept.push(buf.subarray(i, end));
    else removed.push(type);
    i = end;
    if (type === 'IEND') { sawEnd = true; break; }
  }
  if (!sawEnd) throw new Error('IEND 청크가 없습니다');
  return { data: Buffer.concat(kept), removed };
}

/** 파일을 제자리에서 정리한다. 뺀 것이 없으면 쓰지 않는다(mtime 보존). 뺀 청크 이름 목록을 돌려준다. */
export function stripPngMetadataFile(path) {
  const { data, removed } = stripPngMetadata(readFileSync(path));
  if (removed.length > 0) writeFileSync(path, data);
  return removed;
}
