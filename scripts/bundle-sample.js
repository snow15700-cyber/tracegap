// data/sample 파일을 Forge 백엔드가 쓸 수 있는 JS 파일로 바꿔요.
// 샘플 데이터를 고치면 `npm run sample`을 다시 실행하세요.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadRawFromDir } from './load-sample.js';

const here = dirname(fileURLToPath(import.meta.url));
const raw = loadRawFromDir(join(here, '..', 'data', 'sample'));
const out = join(here, '..', 'src', 'generated', 'sample-data.js');
writeFileSync(out, `// 자동 생성 파일 (npm run sample). 직접 고치지 마세요.\nexport default ${JSON.stringify(raw, null, 2)};\n`);
console.log('wrote', out);
