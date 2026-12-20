// ⑤ Rovo 과거 사례 검색 액션
// payload에는 Rovo가 대화에서 뽑은 값(vendor, process, symptom)이 들어와요. 비어 있을 수 있어요.
// 1) 이 Jira 사이트에서 실제로 종결된 TraceGap 사건 이슈 (Jira 검색)
// 2) 앱에 들어 있는 과거 사례 샘플 (source: "demo history"로 표시)
import { getPastCases, getCase } from './storage.js';
import { searchCases } from './jira.js';

const DAY = 86400000;

async function closedJiraCases() {
  const issues = await searchCases('labels = tracegap AND labels not in (tracegap-capa) AND statusCategory = Done ORDER BY updated DESC');
  const out = [];
  for (const i of issues) {
    const st = await getCase(i.key);
    if (!st?.cause) continue;
    const closedAt = st.updatedAt ?? null;
    out.push({
      case: i.key, source: 'jira (closed case on this site)', summary: i.fields.summary,
      symptom: st.input?.symptom ?? null, process: st.cause.process, vendor: st.cause.vendor ?? null, batch: st.cause.batch,
      affected_qty: st.trace?.suspectQty ?? null, precision_loss_qty: st.trace?.precisionLossExtra ?? null,
      trace_rate: st.trace?.traceRate ?? null, corrective_action: st.capaKey && st.capaKey !== 'creating' ? st.capaKey : null,
      linked_cases: st.linkedCases ?? [],
      days_to_close: st.cause.confirmedAt && closedAt ? Math.max(0, Math.round((Date.parse(closedAt) - Date.parse(st.cause.confirmedAt)) / DAY)) : null,
    });
  }
  return out;
}

export async function searchPastCases(payload) {
  let real = [];
  try { real = await closedJiraCases(); } catch (e) { console.warn('closedJiraCases failed', e); }
  const demo = (await getPastCases()).map((c) => ({ ...c, case: String(c.case).replace(/^[A-Z]+-/, 'DEMO-'), source: 'demo history (sample data, not a Jira issue)' }));
  const has = (field, q) => !q || String(field ?? '').toLowerCase().includes(String(q).toLowerCase().replace(/\s+/g, '_')) || String(field ?? '').toLowerCase().includes(String(q).toLowerCase());
  const hits = [...real, ...demo].filter((c) => has(c.vendor, payload?.vendor) && has(c.process, payload?.process) && has(c.symptom, payload?.symptom));
  return {
    count: hits.length,
    jiraCases: hits.filter((c) => c.source.startsWith('jira')).length,
    demoCases: hits.filter((c) => c.source.startsWith('demo')).length,
    note: 'Cases with source "jira" are real closed issues on this site (use their keys). Cases with source "demo history" are sample data: say so and do not present their case ids as Jira issue keys.',
    cases: hits,
  };
}
