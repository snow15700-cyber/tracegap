// data/sample 폴더의 파일을 읽어서 엔진에 넣을 모양으로 만들어요 (내 컴퓨터에서 실행용).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCsv } from '../src/engine/index.js';

export function loadRawFromDir(dir) {
  const csv = (f) => parseCsv(readFileSync(join(dir, f), 'utf8'));
  const json = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  return {
    lots: csv('mes_lots.csv'),
    outsourcing: csv('mes_outsourcing.csv'),
    shipments: csv('mes_shipments.csv'),
    vendorRecords: csv('vendor_records.csv'),
    symptomMap: json('symptom_map.json'),
    processConfig: json('process_config.json'),
    pastCases: json('past_cases.json'),
  };
}
