// Rovo 기능 3개의 계산·문장을 샘플 데이터로 확인해요 (Jira 없이). 실행: npm run check:rovo
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { loadRawFromDir } from './load-sample.js';
import { buildDataset, findCauseCandidates, forwardTrace, makeTasksFromTrace, checkClosure } from '../src/engine/index.js';
import { caseBrief, matchCases, pastStats, vendorRequestDraft, requestTarget } from '../src/engine/rovotext.js';

const here = dirname(fileURLToPath(import.meta.url));
const raw = loadRawFromDir(join(here, '..', 'data', 'sample'));
const ds = buildDataset(raw);
const past = JSON.parse(readFileSync(join(here, '..', 'data', 'sample', 'past_cases.json'), 'utf8')).map((c) => ({ ...c, case: c.case.replace(/^[A-Z]+-/, 'DEMO-'), source: 'demo history' }));
let failed = 0;
const expect = (name, ok, show) => { if (!ok) failed++; console.log(`${ok ? '✅' : '❌'} ${name}${show !== undefined ? `: ${JSON.stringify(show)}` : ''}`); };

const input = { symptom: 'fracture', defectiveBoxes: ['BOX-001', 'BOX-005'], goodBoxes: ['BOX-009'] };
const { candidates } = findCauseCandidates(ds, input);
const trace = forwardTrace(ds, { process: 'heat_treat', batch: 'HT-101' });
const vendor = ds.records.find((r) => r.process === 'heat_treat' && r.outBatch === 'HT-101')?.vendor;

console.log('\n[기능 1: 사건 현황]');
const before = caseBrief({ issueKey: 'DEMO-12', state: { input, candidates }, tasks: [], closure: null });
expect('확정 전 단계', before.stage === 'analyzed – root cause not confirmed yet', before.stage);
expect('1순위 후보 HT-101 + 이유', before.candidates[0].batch === 'HT-101' && before.candidates[0].reasons.length > 0, before.candidates[0].reasons);
expect('종결 전 남은 일 = 원인 확정', before.missingForClosure[0] === 'Confirm the root cause first');
const tasks = makeTasksFromTrace(trace).map((t, i) => ({ ...t, jiraKey: `DEMO-${20 + i}`, due: '2026-12-20', done: i === 0 }));
const cause = { process: 'heat_treat', batch: 'HT-101', processLabel: 'Heat treatment', vendor, confirmedAt: '2026-12-21T10:00:00Z' };
const closure = checkClosure(tasks);
const after = caseBrief({ issueKey: 'DEMO-12', state: { input, candidates, cause, trace, tasks }, tasks, closure, today: '2026-12-21' });
expect('확정 뒤 단계', after.stage === 'cause confirmed – actions in progress', after.stage);
expect('수량은 엔진 값 그대로', after.quantities.suspectQty === trace.suspectQty, after.quantities);
expect('마감 지난 하위 작업 표시', after.tasks.filter((t) => t.overdue).length === tasks.length - 1);
console.log('   readySummary:', after.readySummary);

console.log('\n[기능 2: 과거 사건]');
const q = { vendor, process: 'heat_treat', symptom: null };
const hits = matchCases(past, q, 'DEMO-12');
const st = pastStats(hits, q, true);
expect(`${vendor} 열처리 과거 사건 찾기`, hits.length >= 2 && hits.every((c) => c.vendor === vendor), hits.map((c) => c.case));
expect('재발 문장', /This is the \d+(st|nd|rd|th) case/.test(st.recurrence), st.recurrence);
expect('평균 종결 기간 계산', typeof st.avgDaysToClose === 'number', st.avgDaysToClose);
expect('공정 이름이 달라도 찾기 (Heat treatment / 열처리)', matchCases(past, { process: 'Heat treatment' }).length === matchCases(past, { process: '열처리' }).length && matchCases(past, { process: 'heat_treat' }).length === matchCases(past, { process: '열처리' }).length);
expect('현상 띄어쓰기 달라도 찾기 (low hardness)', matchCases(past, { symptom: 'low hardness' }).length >= 1);
expect('없는 업체는 0건', matchCases(past, { vendor: 'Nobody Inc' }).length === 0);

console.log('\n[기능 3: 업체 시정 요청서]');
const draft = vendorRequestDraft({ issueKey: 'DEMO-12', cause, trace, symptom: 'fracture', past: hits, due: '2026-12-28' });
expect('요청서에 배치·수량·재발·기한', draft.includes('HT-101') && draft.includes(trace.suspectQty.toLocaleString('en-US')) && draft.includes(hits[0].case) && draft.includes('earlier case(s)') && draft.includes('2026-12-28'));
expect('남길 곳: 원인 업체 하위 작업이 없으면 사건 이슈', requestTarget('DEMO-12', { cause, tasks }).issue !== undefined, requestTarget('DEMO-12', { cause, tasks }));
console.log('\n' + draft.split('\n').map((l) => '   ' + l).join('\n'));

console.log(failed ? `\n❌ ${failed}개 실패` : '\n✅ 모두 통과');
process.exit(failed ? 1 : 0);
