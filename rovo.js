// Rovo 에이전트 "TraceGap Case Finder"가 부르는 기능들
// 기능 1 getCaseStatus      : 사건 현황 설명 (읽기)
// 기능 2 searchPastCases    : 과거 사건 찾기 + 재발 정보 (읽기)
// 기능 3 draftVendorRequest : 업체 시정 요청서 초안 만들기 (읽기)
//        postVendorRequest  : 사용자가 확인하면 댓글로 남기기 (쓰기 – Rovo가 실행 전에 확인을 받아요)
// payload에는 Rovo가 대화에서 뽑은 값과, 지금 열린 이슈 정보(payload.context.jira.issueKey)가 들어와요.
import { getPastCases, getCase, saveCase } from './storage.js';
import { searchCases, readIssue, syncTasksFromJira, addComment } from './jira.js';
import { checkClosure, dueDate } from './engine/index.js';
import { caseBrief, matchCases, pastStats, vendorRequestDraft, requestTarget } from './engine/rovotext.js';

const DAY = 86400000;
const KEY_RE = /^[A-Z][A-Z0-9_]+-\d+$/;

// 사용자가 말한 이슈 번호가 있으면 그것, 없으면 지금 열린 이슈
function issueKeyOf(payload) {
  const typed = String(payload?.issueKey ?? '').trim().toUpperCase();
  if (KEY_RE.test(typed)) return typed;
  return payload?.context?.jira?.issueKey ?? null;
}

const ASK_KEY = { found: false, message: 'No case issue is open. Ask the user which case issue they mean (for example QC-12), then call this action again with issueKey.' };
const noCase = (key) => ({ found: false, issue: key, message: `${key} has no TraceGap analysis yet. It may not be an outsourced defect case, or it has not been analyzed. Tell the user to press "Analyze from issue" in the TraceGap panel.` });

// ── 기능 1: 사건 현황 ──
export async function getCaseStatus(payload) {
  const issueKey = issueKeyOf(payload);
  if (!issueKey) return ASK_KEY;
  const state = await getCase(issueKey);
  if (!state) return noCase(issueKey);
  let tasks = state.tasks ?? [];
  let closure = null;
  if (tasks.some((t) => t.jiraKey)) {
    tasks = await syncTasksFromJira(tasks); // 하위 작업 상태는 Jira에서 방금 읽은 값
    closure = checkClosure(tasks);
  }
  let summary = null;
  let status = null;
  let done = false;
  try {
    const f = (await readIssue(issueKey)).fields;
    summary = f?.summary ?? null;
    status = f?.status?.name ?? null;
    done = f?.status?.statusCategory?.key === 'done';
  } catch (e) {
    console.warn('readIssue failed', e);
  }
  return caseBrief({ issueKey, summary, status, done, state, tasks, closure });
}

// ── 기능 2: 과거 사건 ──
// 실제로 종결된 TraceGap 사건 (이 사이트의 Jira 이슈)
async function closedJiraCases() {
  const issues = await searchCases('labels = tracegap AND labels not in (tracegap-capa) AND statusCategory = Done ORDER BY updated DESC');
  const out = [];
  for (const i of issues) {
    const st = await getCase(i.key);
    if (!st?.cause) continue;
    const closedAt = st.updatedAt ?? null;
    out.push({
      case: i.key, source: 'jira (closed case on this site)', summary: i.fields.summary,
      closed: closedAt ? closedAt.slice(0, 10) : null,
      symptom: st.input?.symptom ?? null, process: st.cause.process, vendor: st.cause.vendor ?? null, batch: st.cause.batch,
      affected_qty: st.trace?.suspectQty ?? null, precision_loss_qty: st.trace?.precisionLossExtra ?? null,
      trace_rate: st.trace?.traceRate ?? null, corrective_action: st.capaKey && st.capaKey !== 'creating' ? st.capaKey : null,
      linked_cases: st.linkedCases ?? [],
      days_to_close: st.cause.confirmedAt && closedAt ? Math.max(0, Math.round((Date.parse(closedAt) - Date.parse(st.cause.confirmedAt)) / DAY)) : null,
    });
  }
  return out;
}

async function allPastCases() {
  let real = [];
  try { real = await closedJiraCases(); } catch (e) { console.warn('closedJiraCases failed', e); }
  const demo = (await getPastCases()).map((c) => ({ ...c, case: String(c.case).replace(/^[A-Z]+-/, 'DEMO-'), source: 'demo history (sample data, not a Jira issue)' }));
  return [...real, ...demo];
}

// 지금 사건의 업체·공정·현상 (확정 원인 → 없으면 1순위 후보)
function currentFilter(state) {
  const top = state?.candidates?.[0];
  return { vendor: state?.cause?.vendor ?? null, process: state?.cause?.process ?? top?.process ?? null, symptom: state?.input?.symptom ?? null };
}

export async function searchPastCases(payload) {
  const typed = { vendor: payload?.vendor || null, process: payload?.process || null, symptom: payload?.symptom || null };
  const issueKey = issueKeyOf(payload);
  const state = issueKey ? await getCase(issueKey) : null;
  let q = typed;
  let autoFilled = false;
  // 조건을 하나도 말하지 않았고 사건 이슈에서 물었으면, 이번 사건과 같은 조건으로 찾아요
  if (!typed.vendor && !typed.process && !typed.symptom && state) {
    q = currentFilter(state);
    autoFilled = true;
  }
  const hits = matchCases(await allPastCases(), q, issueKey);
  const stats = pastStats(hits, q, autoFilled);
  return {
    filter: q,
    filterSource: autoFilled ? `taken from the current case ${issueKey}` : 'from the user question',
    jiraCases: hits.filter((c) => c.source.startsWith('jira')).length,
    demoCases: hits.filter((c) => c.source.startsWith('demo')).length,
    ...stats,
    note: 'Use the numbers above as they are (do not recalculate). Cases with source "jira" are real closed issues on this site (use their keys). Cases with source "demo history" are sample data: say so and do not present their ids as Jira issue keys.',
    cases: hits.slice(0, 15),
  };
}

// ── 기능 3: 업체 시정 요청서 ──
async function requestContext(payload) {
  const issueKey = issueKeyOf(payload);
  if (!issueKey) return { error: ASK_KEY };
  const state = await getCase(issueKey);
  if (!state) return { error: noCase(issueKey) };
  if (!state.cause) {
    return { error: { ready: false, issue: issueKey, message: 'The root cause is not confirmed yet. Tell the user to confirm the root cause batch in the TraceGap panel first. Do not draft a request.' } };
  }
  return { issueKey, state };
}

export async function draftVendorRequest(payload) {
  const ctx = await requestContext(payload);
  if (ctx.error) return ctx.error;
  const { issueKey, state } = ctx;
  const { vendor, process } = state.cause;
  const past = matchCases(await allPastCases(), { vendor, process }, issueKey);
  const due = dueDate(7);
  return {
    ready: true,
    issue: issueKey,
    vendor: vendor ?? null,
    replyDue: due,
    previousCases: past.slice(0, 3).map((c) => ({ case: c.case, source: c.source, closed: c.closed ?? null })),
    willPostTo: requestTarget(issueKey, state),
    draft: vendorRequestDraft({ issueKey, cause: state.cause, trace: state.trace, symptom: state.input?.symptom, past, due }),
    note: 'Show the draft to the user exactly as written. Change the wording only if the user asks, and keep every number, batch and issue key. If the user wants it saved, call post-vendor-request with the final text.',
  };
}

export async function postVendorRequest(payload) {
  const ctx = await requestContext(payload);
  if (ctx.error) return ctx.error;
  const { issueKey, state } = ctx;
  const text = String(payload?.text ?? '').trim().slice(0, 5000);
  if (!text) return { posted: false, message: 'No text was given. Call draft-vendor-request first and pass its draft as text.' };
  const target = requestTarget(issueKey, state);
  const commentId = await addComment(target.issue, [
    'TraceGap – vendor corrective action request (drafted by Rovo, approved by the user). Copy it and send it to the vendor by email.',
    '',
    ...text.split('\n'),
  ]);
  if (!commentId) return { posted: false, message: `Could not add a comment to ${target.issue}.` };
  if (target.issue !== issueKey) await addComment(issueKey, [`TraceGap: vendor corrective action request added to ${target.issue}.`]);
  await saveCase(issueKey, { ...state, vendorRequest: { postedTo: target.issue, commentId, at: new Date().toISOString() } });
  return { posted: true, postedTo: target.issue, message: `The request was added as a comment on ${target.issue}. The user still needs to send it to the vendor by email.` };
}
