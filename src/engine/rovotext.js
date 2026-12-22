// Rovo 기능 3개가 쓰는 계산·문장 만들기 (Forge 없이도 돌아가요 → npm run check 로 검사)
// 원칙: 숫자는 여기서 만들고, Rovo는 받은 값을 그대로 설명해요.

const pct = (r) => (r == null ? null : Math.round(r * 1000) / 10);
const n = (x) => (x == null ? '-' : Number(x).toLocaleString('en-US'));
export const symptomText = (s) => String(s ?? '').replace(/_/g, ' ') || 'quality problem';
const lower = (s) => String(s ?? '').toLowerCase();
const ordinal = (k) => `${k}${k % 100 >= 11 && k % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[k % 10] ?? 'th')}`;

// 이슈 단계 이름: 앱이 저장한 값으로 판단해요
function stageOf(state, closure, done) {
  if (done) return 'closed';
  if (!state?.candidates?.length) return 'waiting for analysis';
  if (!state.cause) return 'analyzed – root cause not confirmed yet';
  if (!state.tasks?.some((t) => t.jiraKey)) return 'cause confirmed – action sub-tasks not created yet';
  if (!state.tasks.every(t=>t.jiraKey)) return 'cause confirmed – action sub-tasks incomplete';
  if (closure?.ok) return 'ready to close';
  return 'cause confirmed – actions in progress';
}

function nextStepOf(stage) {
  return {
    'waiting for analysis': 'Fill in the case fields, attach the 3 MES files, then press "Analyze from issue" in the TraceGap panel.',
    'analyzed – root cause not confirmed yet': 'Review the candidates in the TraceGap panel (Cause analysis tab) and confirm the root cause batch there.',
    'cause confirmed – action sub-tasks not created yet': 'Press "Create action sub-tasks" in the TraceGap panel (Actions & closure tab).',
    'cause confirmed – action sub-tasks incomplete': 'Review the existing actions and create only the missing sub-tasks in the TraceGap panel.',
    'cause confirmed – actions in progress': 'Finish the open sub-tasks listed below, then close the case.',
    'ready to close': 'All conditions are met. Close the case with the "Close case" button in the TraceGap panel.',
    closed: 'The case is closed. Use the corrective action issue to follow up with the vendor.',
  }[stage];
}

// 기능 1: 사건 현황
// state = 앱이 저장한 사건 결과, tasks = Jira에서 방금 읽은 하위 작업, closure = checkClosure 결과
export function caseBrief({ issueKey, summary, status, done, state, tasks, closure, today = new Date().toISOString().slice(0, 10) }) {
  const stage = stageOf({ ...state, tasks }, closure, done);
  const candidates = (state.candidates ?? []).slice(0, 3).map((c, i) => ({
    rank: i + 1,
    batch: c.batch,
    process: c.processLabel ?? c.process,
    score: c.score,
    reasons: c.reasons.map((r) => r.text),
  }));
  const cause = state.cause
    ? { batch: state.cause.batch, process: state.cause.processLabel ?? state.cause.process, vendor: state.cause.vendor ?? null, confirmedAt: state.cause.confirmedAt?.slice(0, 10) ?? null }
    : null;
  const t = state.trace;
  const quantities = t
    ? {
        suspectQty: t.suspectQty,
        precisionLossQty: t.precisionLossExtra ?? 0,
        unknownQtyAtTrace: t.unknownQty ?? 0,
        unverifiedQty: closure?.unverified ?? null,
        traceRatePct: pct(t.traceRate),
      }
    : null;
  const taskList = (tasks ?? []).map((x) => ({
    issue: x.jiraKey ?? null,
    action: x.action,
    location: x.location,
    qty: x.qty,
    confirmedQty: x.confirmedQty ?? 0,
    owner: x.assigneeName ?? x.role,
    due: x.due ?? null,
    jiraStatus: x.jiraStatus ?? null,
    done: !!x.done,
    vendorEvidenceAttached: x.locationType === 'vendor' ? !!x.evidence : undefined,
    overdue: !x.done && !!x.due && x.due < today,
  }));
  const open = taskList.filter((x) => !x.done);

  // Rovo가 그대로 쓸 수 있게 문장도 만들어 줘요
  const lines = [];
  if (cause) lines.push(`Root cause confirmed: ${cause.process} ${cause.batch}${cause.vendor ? ` at ${cause.vendor}` : ''}.`);
  else if (candidates[0]) lines.push(`Top candidate: ${candidates[0].process} ${candidates[0].batch} (score ${candidates[0].score}). Reasons: ${candidates[0].reasons.join('; ')}.`);
  if (quantities) lines.push(`Suspect qty ${n(quantities.suspectQty)} pcs, trace rate ${quantities.traceRatePct}%${quantities.unverifiedQty != null ? `, ${n(quantities.unverifiedQty)} pcs not verified yet` : ''}.`);
  if (open.length) lines.push(`${open.length} sub-task(s) still open: ${open.map((x) => `${x.issue ?? x.location} ${x.action}${x.due ? ` (due ${x.due}${x.overdue ? ', OVERDUE' : ''})` : ''}`).join('; ')}.`);
  lines.push(`Next step: ${nextStepOf(stage)}`);

  return {
    found: true,
    issue: issueKey,
    summary: summary ?? null,
    jiraStatus: status ?? null,
    stage,
    candidates,
    confirmedCause: cause,
    quantities,
    tasks: taskList,
    canClose: closure ? closure.ok : false,
    missingForClosure: closure ? closure.reasons : cause ? ['Create the action sub-tasks first'] : ['Confirm the root cause first'],
    inputChangedAfterConfirm: !!state.inputChanged,
    linkedCases: state.linkedCases ?? [],
    readySummary: lines.join(' '),
    nextStep: nextStepOf(stage),
  };
}

// 기능 2: 과거 사건 거르기. q = { vendor, process, symptom } 중 빈 값은 조건 없음
const norm = (s) => lower(s).replace(/[\s_-]+/g, '');
const PROCESS_WORDS = { heat_treat: ['heattreat', 'heattreatment', '열처리'], plating: ['plating', '도금'], sorting: ['sorting', '선별'] };
function sameProcess(caseProcess, q) {
  if (!q) return true;
  const a = norm(caseProcess);
  const b = norm(q);
  if (a.includes(b) || b.includes(a)) return true;
  return Object.entries(PROCESS_WORDS).some(([id, words]) => (norm(id) === a || words.includes(a)) && (norm(id) === b || words.some((w) => b.includes(w))));
}
const sameText = (field, q) => !q || norm(field).includes(norm(q)) || (norm(q).includes(norm(field)) && norm(field).length > 2);

export function matchCases(cases, q, excludeKey = null) {
  return cases
    .filter((c) => c.case !== excludeKey)
    .filter((c) => sameText(c.vendor, q.vendor) && sameProcess(c.process, q.process) && sameText(c.symptom, q.symptom))
    .sort((a, b) => String(b.closed ?? '').localeCompare(String(a.closed ?? '')));
}

const avg = (xs) => {
  const v = xs.filter((x) => typeof x === 'number');
  return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 : null;
};

// 재발 정보와 평균 (Rovo가 계산하지 않게 여기서)
export function pastStats(hits, q, forCurrentCase) {
  const last = hits[0] ?? null;
  const what = [q.vendor, q.process && symptomText(q.process), q.symptom && symptomText(q.symptom)].filter(Boolean).join(' / ') || 'all cases';
  let recurrence;
  if (!forCurrentCase) recurrence = `${hits.length} past case(s) match ${what}.`;
  else if (hits.length === 0) recurrence = `First case of this kind (${what}). No earlier closed case matches.`;
  else recurrence = `This is the ${ordinal(hits.length + 1)} case of this kind (${what}). The last one was ${last.case}${last.closed ? ` (closed ${last.closed})` : ''}.`;
  return {
    count: hits.length,
    avgDaysToClose: avg(hits.map((c) => c.days_to_close)),
    avgAffectedQty: avg(hits.map((c) => c.affected_qty)),
    lastCase: last ? { case: last.case, source: last.source, closed: last.closed ?? null, root_cause: last.root_cause ?? null, corrective_action: last.corrective_action ?? last.actions ?? null } : null,
    recurrence,
  };
}

// 기능 3: 업체 시정 요청서 초안 (영어, 업체에 그대로 보낼 수 있게)
export function vendorRequestDraft({ issueKey, cause, trace, symptom, past, due }) {
  const proc = cause.processLabel ?? cause.process;
  const vendor = cause.vendor ?? 'Supplier';
  const lines = [
    `Subject: [${issueKey}] Corrective action request – ${proc} batch ${cause.batch}`,
    '',
    `Dear ${vendor},`,
    '',
    `We received a customer complaint (${symptomText(symptom)}). Our investigation${cause.confirmedAt ? ` on ${cause.confirmedAt.slice(0, 10)}` : ''} confirmed that ${proc} batch ${cause.batch}, processed at your site, is the root cause.`,
    `Suspect quantity: ${n(trace?.suspectQty)} pcs (trace rate ${pct(trace?.traceRate) ?? '-'}%).`,
  ];
  if (past?.length) {
    const prev = past.slice(0, 3).map((c) => `${c.case}${c.closed ? ` (${c.closed})` : ''}${c.root_cause ? ` – ${c.root_cause}` : ''}`);
    lines.push('', `This is not the first quality issue with your ${proc} process: we recorded ${past.length} earlier case(s) (all symptoms): ${prev.join('; ')}.`);
  }
  lines.push(
    '',
    `Please reply by ${due} with:`,
    `  1. Root cause analysis of the process deviation in batch ${cause.batch}`,
    '  2. Permanent corrective action and the date it takes effect',
    '  3. Inspection results for your next 3 lots of our parts',
    '  4. How you will keep batch and basket records traceable to our LOT numbers',
    '',
    `Reference: ${issueKey}`,
    'Thank you.',
  );
  return lines.join('\n');
}

// 요청서를 남길 곳: 원인 업체의 하위 작업이 있으면 거기, 없으면 사건 이슈
export function requestTarget(issueKey, state) {
  const v = lower(state?.cause?.vendor);
  const t = (state?.tasks ?? []).find((x) => x.jiraKey && x.locationType === 'vendor' && v && lower(x.location) === v);
  return t ? { issue: t.jiraKey, kind: 'vendor sub-task' } : { issue: issueKey, kind: 'case issue (no sub-task for this vendor)' };
}
