// ④ 종결 차단: 조치 작업이 다 끝나고 미확인 수량이 0일 때만 종결 가능
export function makeTasksFromTrace(trace) {
  const byLoc = new Map();
  for (const l of trace.lines) {
    const e = byLoc.get(l.location) ?? { location: l.location, locationType: l.locationType, qty: 0, lots: new Set(), confirmedQty: 0, done: false, evidence: false };
    e.qty += l.qty; e.lots.add(`${l.lot}${l.ref ? ' ' + l.ref : ''}`);
    byLoc.set(l.location, e);
  }
  const action = { customer: 'Customer containment', warehouse: 'Quarantine & re-inspect', vendor: 'Ask vendor to quarantine', unknown: 'Investigate missing qty', scrap: 'Confirm scrap record' };
  return [...byLoc.values()].map((t) => ({ ...t, lots: [...t.lots], action: action[t.locationType] ?? 'Check', ...(TASK_OWNER[t.locationType] ?? TASK_OWNER.unknown) }));
}

// 위치별 담당 역할과 마감일(일). 역할별 실제 담당자는 TraceGap 화면에서 정해요.
export const ROLES = { sales: 'Sales', quality: 'Quality', purchasing: 'Purchasing' };
export const TASK_OWNER = {
  customer: { role: 'sales', dueDays: 1 },
  warehouse: { role: 'quality', dueDays: 2 },
  vendor: { role: 'purchasing', dueDays: 2 },
  unknown: { role: 'quality', dueDays: 3 },
  scrap: { role: 'quality', dueDays: 3 },
};

export function dueDate(dueDays, from = new Date()) {
  const d = new Date(from.getTime() + dueDays * 86400000);
  return d.toISOString().slice(0, 10); // Jira 마감일 형식 YYYY-MM-DD
}

// 업체는 Jira 계정이 없어서, 보낼 메일 문장을 만들어 줘요 (복사해서 보내요)
export function vendorEmail({ task, issueKey, cause, due }) {
  const batch = cause ? `${cause.processLabel ?? cause.process} batch ${cause.batch}` : 'the suspected batch';
  return [
    `Subject: [${issueKey}] Quarantine request – ${task.qty.toLocaleString('en-US')} pcs (${batch})`,
    '',
    `Dear ${task.location},`,
    '',
    `We have confirmed a quality problem linked to ${batch}.`,
    `Please quarantine the following parts that are still at your site:`,
    ...task.lots.map((l) => `  - ${l}`),
    `  Total: ${task.qty.toLocaleString('en-US')} pcs`,
    '',
    `Please reply by ${due} with:`,
    `  1. A photo of the quarantined parts with the hold tag`,
    `  2. The quantity you counted`,
    '',
    `Reference: ${issueKey}`,
    `Thank you.`,
  ].join('\n');
}

export function checkClosure(tasks) {
  const reasons = [];
  const unverified = tasks.reduce((s, t) => s + Math.max(0, t.qty - (t.confirmedQty ?? 0)), 0);
  const notCreated = tasks.filter((t) => !t.jiraKey);
  const open = tasks.filter((t) => t.jiraKey && !t.done);
  if (notCreated.length) reasons.push(`Create the Jira sub-tasks first (${notCreated.length} missing)`);
  if (open.length) reasons.push(`${open.length} sub-task(s) not Done in Jira: ${open.map((t) => t.jiraKey).join(', ')}`);
  if (unverified > 0) reasons.push(`${unverified} pcs not verified yet`);
  const noEvidence = tasks.filter((t) => t.locationType === 'vendor' && !t.evidence);
  if (noEvidence.length) reasons.push(`Attach vendor quarantine evidence (photo) to: ${noEvidence.map((t) => t.jiraKey ?? t.location).join(', ')}`);
  return { ok: reasons.length === 0, unverified, reasons };
}
