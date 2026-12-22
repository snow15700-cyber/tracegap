// 샘플 데이터로 계산해서 기획서 4장 숫자가 나오는지 확인해요.
// 실행: npm run check
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadRawFromDir } from './load-sample.js';
import { buildDataset, findCauseCandidates, forwardTrace, compareLotMethod, validateVendorUpload, makeTasksFromTrace, checkClosure, dueDate, vendorEmail } from '../src/engine/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const raw = loadRawFromDir(join(here, '..', 'data', 'sample'));
const ds = buildDataset(raw);
let failed = 0;
const norm = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);
const expect = (name, got, want) => {
  const ok = JSON.stringify(norm(got)) === JSON.stringify(norm(want));
  if (!ok) failed++;
  console.log(`${ok ? '✅' : '❌'} ${name}: ${JSON.stringify(got)}${ok ? '' : `  (기대값 ${JSON.stringify(want)})`}`);
};

console.log('\n[업로드 검사]');
const v = validateVendorUpload(raw.vendorRecords, ds);
v.issues.forEach((i) => console.log(`  ${i.level} row ${i.row ?? '-'} ${i.code}: ${i.message}`));
expect('오류(error) 개수', v.issues.filter((i) => i.level === 'error').length, 0);

console.log('\n[① 원인 후보] 현상 = fracture, 불량 BOX-001·BOX-005, 정상 BOX-009');
const c = findCauseCandidates(ds, { symptom: 'fracture', defectiveBoxes: ['BOX-001', 'BOX-005'], goodBoxes: ['BOX-009'] });
c.candidates.forEach((x, i) => console.log(`  ${i + 1}. ${x.processLabel} ${x.batch}  점수 ${x.score}\n     - ${x.reasons.map((r) => r.text).join('\n     - ')}`));
expect('1순위', c.candidates[0]?.batch, 'HT-101');

console.log('\n[② 영향 범위] 확정 = heat_treat HT-101');
const t = forwardTrace(ds, { process: 'heat_treat', batch: 'HT-101' });
expect('위험 제품 (HT-101 거친 수량)', t.riskQty, 10000);
expect('의심 대상 합계', t.suspectQty, 14000);
expect('정밀도 손실 추가 검사', t.precisionLossExtra, 4000);
expect('위치별 수량', t.byLocation, { 'Customer A': 3000, 'Our warehouse': 3500, Unknown: 500, 'Jeongmil Sorting': 3000, 'Customer B': 4000 });
expect('추적률 (%)', Math.round(t.traceRate * 1000) / 10, 96.4);
console.log('  분류별:', t.byClass);
t.warnings.forEach((w) => console.log(`  ⚠ ${w.code}: ${w.message}`));

console.log('\n[함정] 기존 방식: LOT P-001 전체 확인');
const cmp = compareLotMethod(ds, t, ['P-001']);
expect('기존 방식 실제 추적률', cmp.actualRate, 0.6);
expect('놓친 위험 / 불필요 검사', [cmp.missedRisk, cmp.unnecessaryChecks], [4000, 4000]);

console.log('\n[④ 종결 차단]');
const tasks = makeTasksFromTrace(t);
tasks.forEach((x) => console.log(`  - ${x.action} @ ${x.location}: ${x.qty} (${x.lots.join(', ')})`));
expect('처음엔 종결 불가', checkClosure(tasks).ok, false);
expect('업체 작업 담당 역할·마감', [tasks.find((x) => x.locationType === 'vendor').role, tasks.find((x) => x.locationType === 'vendor').dueDays], ['purchasing', 2]);
expect('고객 작업 마감 1일', dueDate(1, new Date('2026-12-20T00:00:00Z')), '2026-12-21');
const mail = vendorEmail({ task: tasks.find((x) => x.locationType === 'vendor'), issueKey: 'DEMO-2', cause: { processLabel: 'Heat treatment', batch: 'HT-101' }, due: '2026-12-22' });
expect('업체 메일에 이슈 번호·배치', mail.includes('[DEMO-2]') && mail.includes('HT-101'), true);
tasks.forEach((x, i) => { x.jiraKey = `DEMO-${10 + i}`; });
for (const x of tasks) { x.done = true; x.confirmedQty = x.locationType === 'unknown' ? 450 : x.qty; x.evidence = true; }
const mid = checkClosure(tasks);
expect('폐기 기록 450 확인 후 남은 수량', mid.unverified, 50);
tasks.find((x) => x.locationType === 'unknown').confirmedQty = 500;
expect('50개 확인 후 종결 가능', checkClosure(tasks).ok, true);

console.log('\n[② 사건 이슈 입력: 필드 + 첨부 MES]');
{
  const { readCaseFields, readMesFiles } = await import('../src/engine/index.js');
  const { readFileSync } = await import('node:fs');
  const names = { customfield_1: 'Symptom', customfield_2: 'Defective boxes', customfield_3: 'Good boxes', customfield_4: '외부 업체 문제로 판단한 근거' };
  const fields = { customfield_1: { value: '파손' }, customfield_2: 'BOX-001, BOX-005', customfield_3: 'BOX-009', customfield_4: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'FMEA OK' }] }] } };
  const inp = readCaseFields(fields, names);
  expect('필드 읽기 (현상·상자·근거)', [inp.symptom, inp.defectiveBoxes, inp.goodBoxes, inp.rationale], ['fracture', ['BOX-001', 'BOX-005'], ['BOX-009'], 'FMEA OK']);
  const files = ['mes_lots', 'mes_outsourcing', 'mes_shipments'].map((f) => ({ fileName: `${f}.csv`, text: readFileSync(new URL(`../data/sample/${f}.csv`, import.meta.url), 'utf8') }));
  const good = readMesFiles([...files, { fileName: 'photo.jpg', text: '' }]);
  expect('MES 3개 인식, 오류 없음', [good.ok, good.files.map((f) => f.kind)], [true, ['lots', 'outsourcing', 'shipments']]);
  const bad = readMesFiles([{ fileName: 'shipments_dec.csv', text: 'box,lot,sub_batch,customer,qty,ship_date\nBOX-001,P-001,BK-01,Customer A,3000,2026-12-04\nBOX-005,P-002,SR-302,Customer B,,2026-12-05\n' }]);
  expect('출하 파일 3번째 줄 수량 비어 있음', bad.issues.map((i) => `${i.row}:${i.message}`), ['3:qty is empty']);
  const ds2 = buildDataset({ ...raw, ...good.mes });
  expect('첨부 MES로 1순위 HT-101', findCauseCandidates(ds2, inp).candidates[0].batch, 'HT-101');
}

console.log(failed ? `\n❌ ${failed}개 틀림` : '\n✅ 기획서 4장 숫자와 모두 일치');
process.exit(failed ? 1 : 0);
