// 화면(Custom UI)에서 invoke('이름')으로 부르는 백엔드 함수들
import ResolverPkg from '@forge/resolver';
import { buildDataset, forwardTrace, compareLotMethod, validateVendorUpload, mergeVendorRecords, makeTasksFromTrace, checkClosure, ROLES, dueDate, vendorEmail } from './engine/index.js';
import { getRaw, saveRaw, getCase, saveCase, addHistory, getHistory, defaultRaw, getRoles, getRoleConfig, saveRoles } from './storage.js';
import { createActionTasks, syncTasksFromJira, listOwnerSpaces, listSpaceMembers, recordConfirmation, moveCaseToPhase, writeResultFields, readIssue, searchCases, listFieldNames, listIssueTypeNames, RESULT_FIELDS, closeIssueAsUser, issueStatus } from './jira.js';
import { parseStrictCsv, validQty } from './engine/mes-schema.js';
import { FIELD_NAMES } from './engine/caseinput.js';
import { analyzeCase, caseDataset, CASE_TYPE, vendorFingerprint, caseInputFingerprint } from './analyze.js';
import { linkSameBatchCases, createCorrectiveAction } from './followup.js';
import { caseStatus } from './context.js';
import { actionStage } from './engine/workflow-phase.js';
import { validateOwners } from './engine/space-members.js';
import { validate as validateClosure } from './validator.js';
const caseSpace = issueKey => issueKey.split('-').slice(0,-1).join('-');

// 번들러마다 default 처리가 달라서 둘 다 받아요
const Resolver = ResolverPkg.default ?? ResolverPkg;
const resolver = new Resolver();

// issueKey를 주면 그 사건 이슈에 첨부한 MES 파일을 공용 데이터 위에 덮어써요
async function dataset(issueKey) {
  const raw = await getRaw();
  if (!raw?.vendorRecords?.length) throw new Error('Upload vendor records first in TraceGap > Import & Validate.');
  const caseMes = issueKey ? (await getCase(issueKey))?.caseMes : null;
  if (!caseMes?.lots || !caseMes?.outsourcing || !caseMes?.shipments) throw new Error('Analyze the three MES attachments on this case first.');
  return { raw, ds: caseDataset(raw, caseMes) };
}

// ── 데이터 올리기 (전역 페이지) ──
resolver.define('uploadCsv', async ({ payload, context }) => {
  // kind = mes_lots | mes_outsourcing | mes_shipments | vendor_records
  // 업체 기록은 저장된 목록에 덧붙여요 (replace: true면 전체를 이 파일로 바꿔요)
  const { kind, text, dryRun, fileName, replace } = payload;
  if (kind !== 'vendor_records') throw new Error('MES CSV files must be attached to the case issue.');
  let rows;
  try {
    rows = parseStrictCsv(text).rows;
    if (!rows.length) throw new Error('No data rows; stored records were not changed.');
    for (const [i, r] of rows.entries()) for (const key of ['qty_in', 'qty_out', 'qty_scrap']) {
      if ((key !== 'qty_scrap' || r[key]) && !validQty(r[key])) throw new Error(`Row ${i+2}: ${key} must be a non-negative whole quantity`);
    }
  } catch (e) { return { ok: false, saved: false, issues: [{ level: 'error', message: e.message }] }; }
  const stored = await getRaw();
  const raw = { ...(stored ?? defaultRaw()), lots: [], outsourcing: [], shipments: [] }; // 처음이면 설정만 가져오고 기록은 빈 목록
  const merged = mergeVendorRecords(replace ? [] : raw.vendorRecords ?? [], rows);
  const next = { ...raw, vendorRecords: merged.rows };
  const all = validateVendorUpload(merged.rows, buildDataset(next));
  // 이번에 올린 줄의 문제만 보여 줘요 (줄 번호 = 올린 파일의 줄). 예전에 저장된 줄은 이미 받아들인 것이라 막지 않아요.
  const issues = [];
  for (const i of all.issues) {
    if (i.row == null) issues.push({ ...i, level: 'warn' });
    else if (merged.origin[i.row - 2] != null) issues.push({ ...i, row: merged.origin[i.row - 2] });
  }
  const ok = !issues.some((x) => x.level === 'error');
  if (ok && JSON.stringify(next).length > 230000) {
    issues.push({ row: null, level: 'error', message: 'Storage is full (about 1,500 rows). Download the CSV, remove old rows, and upload it with "Replace all".' });
  }
  const canSave = !issues.some((x) => x.level === 'error');
  if (!dryRun && canSave) {
    await saveRaw(next);
    await addHistory({ kind, fileName: fileName ?? null, rows: rows.length, ...merged.counts, replace: !!replace, by: context.accountId ?? null });
  }
  return { ok: canSave, issues, rows: rows.length, ...merged.counts, total: merged.rows.length, replace: !!replace, saved: !dryRun && canSave };
});

resolver.define('getDataSummary', async () => {
  const raw = await getRaw();
  if (!raw) return { loaded: false };
  const ds = buildDataset({ ...raw, lots: [], outsourcing: [], shipments: [] });
  const lastUpload = (await getHistory()).filter((h) => h.kind === 'vendor_records').at(-1);
  return { loaded: ds.records.length > 0, vendors: new Set(ds.records.map((r) => r.vendor)).size, records: ds.records.length, lastUpload: lastUpload?.at ?? null, validation: validateVendorUpload(raw.vendorRecords, ds) };
});

// 저장된 업체 기록 목록 (전역 페이지 표 + CSV 내려받기)
resolver.define('listVendorRecords', async () => {
  const raw = await getRaw();
  const rows = raw?.vendorRecords ?? [];
  if (!rows.length) return { rows: [], columns: [], general: [], lastUpload: null };
  const columns = Object.keys(rows[0]);
  const { issues } = validateVendorUpload(rows, buildDataset({ ...raw, lots: [], outsourcing: [], shipments: [] }));
  const byRow = {};
  for (const i of issues) if (i.row) (byRow[i.row] ??= []).push(`${i.level}: ${i.message}`);
  const history = await getHistory();
  const lastUpload = [...history].reverse().find((h) => h.kind === 'vendor_records') ?? null;
  return {
    columns,
    rows: rows.map((r, i) => ({ ...r, _row: i + 2, _warnings: byRow[i + 2] ?? [] })),
    general: issues.filter((i) => !i.row).map((i) => `${i.level}: ${i.message}`),
    lastUpload,
  };
});

// ── 사건 패널 (이슈 패널) ──
// ⑥ 이슈 필드에 결과 숫자 적기 (실패해도 화면 작업은 계속)
export async function syncFields(issueKey, state) {
  if (!state?.trace) return;
  try {
    await writeResultFields(issueKey, {
      causeBatch: state.cause?.batch ?? undefined,
      suspectQty: state.trace.suspectQty,
      unverifiedQty: state.closure?.unverified ?? state.trace.suspectQty,
      traceRate: Math.round(state.trace.traceRate * 1000) / 10,
    });
  } catch (e) {
    console.warn('syncFields failed', e);
  }
}

// 하위 작업 상태를 Jira에서 다시 읽어 종결 조건을 새로 계산해요
async function refreshFromJira(issueKey, state) {
  if (!state?.tasks?.some((t) => t.jiraKey)) return state;
  const tasks = await syncTasksFromJira(state.tasks);
  const next = { ...state, tasks, closure: checkClosure(tasks) };
  await saveCase(issueKey, next);
  await syncFields(issueKey, next);
  return next;
}

resolver.define('getCase', async ({ context }) => {
  const issueKey = context.extension.issue.key;
  const [state, roles, status] = await Promise.all([getCase(issueKey).then((s) => refreshFromJira(issueKey, s)), getRoles(caseSpace(issueKey)), issueStatus(issueKey)]);
  return { issueKey, state, roles, roleLabels: ROLES, status };
});

// 패널 "Close case": Jira 완료로 옮기기 (검사기가 막으면 이유를 보여 줘요)
resolver.define('closeCase', async ({ context }) => {
  const issueKey = context.extension.issue.key;
  const check=await validateClosure({issue:{key:issueKey}});
  if(!check.result)return {ok:false,message:check.errorMessage,status:await issueStatus(issueKey),state:await getCase(issueKey)};
  const r = await closeIssueAsUser(issueKey);
  let followupWarning = null;
  if (r.ok) {
    // The Jira transition has succeeded. Do not rely on an app-generated
    // update event (which can be filtered) to create the follow-up.
    try { await createCorrectiveAction(issueKey, { transitionConfirmed: true }); }
    catch {
      followupWarning = 'Case closed, but CAPA creation could not be verified. Check linked work items before retrying.';
    }
  }
  return { ...r, status: await issueStatus(issueKey), state: await getCase(issueKey), ...(followupWarning ? { followupWarning } : {}) };
});

// 이슈 오른쪽 한 줄 요약용
resolver.define('getSummary', async ({ context }) => {
  const issueKey = context.extension.issue.key;
  const st = await getCase(issueKey);
  return {
    issueKey, status: caseStatus(st),
    cause: st?.cause ? `${st.cause.processLabel ?? st.cause.process} ${st.cause.batch}` : null,
    vendor: st?.cause?.vendor ?? null,
    top: !st?.cause && st?.candidates?.[0] ? `${st.candidates[0].processLabel} ${st.candidates[0].batch}` : null,
    suspectQty: st?.trace?.suspectQty ?? null, unverified: st?.closure?.unverified ?? null, traceRate: st?.trace?.traceRate ?? null,
    openTasks: st?.tasks ? st.tasks.filter((t) => !t.done).length : null, totalTasks: st?.tasks?.length ?? null,
    closureOk: st?.closure?.ok ?? null, capaKey: st?.capaKey && st.capaKey !== 'creating' ? st.capaKey : null, linked: st?.linkedCases ?? [],
  };
});

// 패널 버튼: 이슈 필드와 첨부한 MES 파일로 다시 분석
resolver.define('analyzeFromIssue', async ({ context, payload }) => {
  const issueKey = context.extension.issue.key;
  const r = await analyzeCase(issueKey, { source: 'button', mesMappings: payload?.mesMappings });
  return { ...r, state: await getCase(issueKey), status: await issueStatus(issueKey).catch(() => null) };
});

resolver.define('refreshTasks', async ({ context }) => {
  const issueKey = context.extension.issue.key;
  const state = await refreshFromJira(issueKey, await getCase(issueKey));
  const workflow = state?.tasks?.length && state.tasks.every(t=>t.jiraKey) ? await moveCaseToPhase(issueKey, 'active') : null;
  return { ...state, jiraStatus: await issueStatus(issueKey).catch(()=>null), workflow };
});

resolver.define('confirmCause', async ({ payload, context }) => {
  const issueKey = context.extension.issue.key;
  const prev = (await getCase(issueKey)) ?? {};
  const currentStatus = await issueStatus(issueKey);
  if (!currentStatus || currentStatus.category === 'done') throw new Error('Cannot confirm a closed or unreadable case.');
  if (prev.inputChanged || !prev.mesCheck?.ok || !prev.analyzedAt || !prev.candidates?.some((c) => c.process === payload.process && c.batch === payload.batch)) throw new Error('Run a valid analysis before confirming a candidate.');
  payload = { process: payload.process, batch: payload.batch, ...prev.input };
  const { raw, ds } = await dataset(issueKey);
  const currentIssue = await readIssue(issueKey);
  if (caseInputFingerprint(currentIssue) !== (prev.analyzedFingerprint ?? prev.fingerprint)) throw new Error('Issue fields or attachments changed. Analyze again.');
  if (prev.vendorFingerprint && prev.vendorFingerprint !== vendorFingerprint(raw)) throw new Error('Vendor records changed. Analyze again.');
  const trace = forwardTrace(ds, payload); // { process, batch }
  if (!trace.lines?.length || !trace.suspectQty) throw new Error('No affected quantity found; verify the evidence before confirming.');
  const firstLot = ds.shipments.find((s) => s.box === (payload.defectiveBoxes?.[0] ?? ''))?.lot;
  const lotMethod = compareLotMethod(ds, trace, firstLot ? [firstLot] : Object.keys(trace.riskByLot).slice(0, 1));
  if(prev.tasksCreationUncertain || prev.tasksCreating) throw new Error('Action creation must be reconciled before changing the confirmed cause.');
  const created = prev.tasks?.some((t) => t.jiraKey);
  if (created) throw new Error('Action tasks already exist; the confirmed scope is locked.');
  if (created && prev.cause?.batch !== payload.batch) {
    throw new Error(`Action sub-tasks were already created for ${prev.cause.batch}. Delete those sub-tasks before changing the root cause.`);
  }
  // 같은 원인을 다시 확정하면 이미 만든 하위 작업·확인 수량을 그대로 둬요 (중복 생성 방지)
  const tasks = created ? prev.tasks : makeTasksFromTrace(trace);
  const candidate = prev.candidates?.find((c) => c.batch === payload.batch);
  const vendor = ds.records.find((r) => r.process === payload.process && r.outBatch === payload.batch)?.vendor ?? null;
  const cause = { ...payload, processLabel: candidate?.processLabel ?? payload.process, vendor, confirmedBy: context.accountId ?? null, confirmedAt: new Date().toISOString() };
  const state = { ...prev, cause, trace, lotMethod, tasks, closure: checkClosure(tasks) };
  await saveCase(issueKey, state);
  // 이슈 기록(댓글·라벨)에 남기기. 실패해도 확정 자체는 유지해요.
  try {
    await recordConfirmation(issueKey, { cause, vendor, accountId: context.accountId, trace });
  } catch (e) {
    console.warn('recordConfirmation failed', e);
  }
  // ⑧ 같은 배치를 원인으로 본 다른 진행 중 사건과 연결
  try {
    state.linkedCases = await linkSameBatchCases(issueKey, cause);
    if (state.linkedCases.length) await saveCase(issueKey, state);
  } catch (e) {
    console.warn('linkSameBatchCases failed', e);
  }
  await syncFields(issueKey, state);
  const workflow = await moveCaseToPhase(issueKey, 'prepare');
  return { ...state, jiraStatus: await issueStatus(issueKey).catch(() => null), workflow };
});

resolver.define('createTasks', async ({ context }) => {
  const issueKey = context.extension.issue.key;
  const state = await getCase(issueKey);
  if (!state?.tasks?.length || state.inputChanged) throw new Error('Confirm a valid, current cause first.');
  const currentStatus = await issueStatus(issueKey);
  if (!currentStatus || currentStatus.category === 'done') throw new Error('Cannot create actions for a closed or unreadable case.');
  // 이미 만들었거나 만드는 중이면 다시 만들지 않아요 (버튼 두 번 클릭, 동시 실행 방지)
  if (state.tasks.every((t) => t.jiraKey)) {
    const workflow = await moveCaseToPhase(issueKey, 'active');
    return { ...state, jiraStatus: await issueStatus(issueKey).catch(()=>null), workflow };
  }
  if (state.tasksCreationUncertain || state.tasksCreating) throw new Error('A previous creation request has not been reconciled. Check the Jira sub-tasks before retrying; contact the app administrator to avoid duplicates.');
  const started=Date.now();
  await saveCase(issueKey, { ...state, tasksCreating: started });
  // 역할별 담당자 (정하지 않은 역할은 버튼을 누른 사람)
  const roles = await getRoles(caseSpace(issueKey));
  const prepared = state.tasks.map((t) => {
    if(t.jiraKey)return t;
    const owner = roles[t.role]?.accountId ? roles[t.role] : { accountId: context.accountId, displayName: null };
    const due = dueDate(t.dueDays ?? 2);
    const cause = state.candidates?.find((c) => c.batch === state.cause?.batch) ?? state.cause;
    const email = t.locationType === 'vendor' ? vendorEmail({ task: t, issueKey, cause, due }) : null;
    return { ...t, due, assignee: owner.accountId, assigneeName: owner.displayName, vendorEmail: email, extraText: email };
  });
  // Persist each acknowledged issue key. A definitive HTTP rejection can safely
  // resume the missing tasks; an ambiguous response must not be retried blindly.
  const pending=prepared.map((t,i)=>({t,i})).filter(({t})=>!t.jiraKey);
  let tasks=prepared.map(({extraText,...t})=>t);
  try {
    await createActionTasks(issueKey,pending.map(x=>x.t),async(i,key)=>{
      const idx=pending[i].i;
      tasks=tasks.map((t,j)=>j===idx?{...t,jiraKey:key}:t);
      await saveCase(issueKey,{...state,tasks,closure:checkClosure(tasks),tasksCreating:started});
    });
  } catch(e) {
    const uncertain=!e.definitive;
    await saveCase(issueKey,{...state,tasks,closure:checkClosure(tasks),tasksCreating:null,tasksCreationUncertain:uncertain});
    if(uncertain)throw new Error('Creation response could not be verified. Check Jira before retrying to avoid duplicate sub-tasks. '+e.message);
    throw new Error(e.message+' Existing successfully created actions were saved; reopen or refresh before retrying missing actions.');
  }
  if(!tasks.every(t=>t.jiraKey))throw Error('Action creation incomplete. Check Jira before continuing.');
  const next={...state,tasks,closure:checkClosure(tasks),tasksCreating:null,tasksCreationUncertain:false};
  await saveCase(issueKey,next);
  const workflow = await moveCaseToPhase(issueKey, 'active');
  return { ...next, jiraStatus: await issueStatus(issueKey).catch(()=>null), workflow };
});

// 패널에서는 확인 수량만 고쳐요. 완료 여부와 증빙은 Jira 하위 작업에서 읽어요.
resolver.define('updateTask', async ({ payload, context }) => {
  const issueKey = context.extension.issue.key;
  const state = await getCase(issueKey);
  const { confirmedQty } = payload.changes ?? {};
  const task = state?.tasks?.find((t) => t.location === payload.location);
  if (!task || confirmedQty === undefined || !Number.isSafeInteger(Number(confirmedQty)) || Number(confirmedQty) < 0 || Number(confirmedQty) > task.qty) throw new Error('Verified quantity must be a whole number between zero and the task quantity.');
  const tasks = state.tasks.map((t) => t.location === payload.location ? { ...t, confirmedQty: Number(confirmedQty) } : t);
  const closure = checkClosure(tasks);
  await saveCase(issueKey, { ...state, tasks, closure });
  await syncFields(issueKey, { ...state, closure });
  return { tasks, closure };
});

// ── 사건 현황판 (전역 페이지): JQL로 TraceGap 사건을 찾고 저장된 결과를 붙여요 ──
export const CASES_JQL = 'labels = tracegap AND labels not in (tracegap-capa) ORDER BY updated DESC';
// 원인 확정 전 사건도 보이도록 업무 유형으로도 찾아요 (그 유형이 없으면 라벨로만)
const CASES_JQL_ALL = '(labels = tracegap OR issuetype = "Outsourced defect case") AND (labels is EMPTY OR labels not in (tracegap-capa)) ORDER BY updated DESC';
const stageOf = actionStage;
resolver.define('listCases', async () => {
  let jql = CASES_JQL_ALL;
  let issues;
  try { issues = await searchCases(jql); } catch { jql = CASES_JQL; issues = await searchCases(jql); }
  const rows = await Promise.all(issues.map(async (i) => {
    const st = await getCase(i.key);
    return {
      key: i.key, summary: i.fields.summary, status: i.fields.status?.name, statusCategory: i.fields.status?.statusCategory?.key,
      cause: st?.cause?.batch ?? null, suspectQty: st?.trace?.suspectQty ?? null, unverified: st?.closure?.unverified ?? null,
      traceRate: st?.trace?.traceRate ?? null, openTasks: (st?.tasks ?? []).filter((t) => !t.done).length,
      capaKey: st?.capaKey && st.capaKey !== 'creating' ? st.capaKey : null, linked: st?.linkedCases ?? [],
      owner: i.fields.assignee?.displayName ?? null, stage: stageOf(st, i.fields.status?.statusCategory?.key),
      tasksDone: (st?.tasks ?? []).filter((t) => t.jiraKey && t.done).length, tasksTotal: (st?.tasks ?? []).filter((t) => t.jiraKey).length,
    };
  }));
  return { jql, rows };
});

// ── 설정 점검표 (전역 페이지): 새 사이트에 설치했을 때 빠진 설정을 알려줘요 ──
const INPUT_FIELDS = [
  ['symptom', 'Symptom', 'Dropdown: fracture, low_hardness, rust, coating_peel, mixed_parts, dimension_escape'],
  ['defectiveBoxes', 'Defective boxes', 'Short text'], ['goodBoxes', 'Good boxes', 'Short text'],
  ['complaints', 'Complaint refs', 'Short text (optional)'], ['rationale', 'External cause rationale', 'Paragraph (optional)'],
];
const OUTPUT_FIELDS = [
  ['causeBatch', 'Cause batch', 'Short text'], ['suspectQty', 'Suspect qty', 'Number'],
  ['unverifiedQty', 'Unverified qty', 'Number'], ['traceRate', 'Trace rate (%)', 'Number'],
];
resolver.define('setupCheck', async () => {
  const [fieldNames, typeNames, raw, roles] = await Promise.all([listFieldNames(), listIssueTypeNames(), getRaw(), getRoles()]);
  const countField = (re) => fieldNames.filter((n) => re.test(n)).length;
  const hasField = (re) => countField(re) === 1;
  const items = [
    { group: 'Data', name: 'Vendor records uploaded', ok: !!raw?.vendorRecords?.length, fix: 'Upload vendor records in Import & Validate.' },
    { group: 'Issue type', name: 'Work type "Outsourced defect case"', ok: typeNames.some((n) => CASE_TYPE.test(n)), fix: 'Space settings > Work types > Add work type > Create work type.' },
    ...INPUT_FIELDS.map(([k, label, type]) => ({ group: 'Case input fields', name: `${label} (${type})`, ok: hasField(FIELD_NAMES[k]), fix: 'Add to the Outsourced defect case work type (description fields).' })),
    ...OUTPUT_FIELDS.map(([k, label, type]) => ({ group: 'Result fields', name: `${label} (${type})`, ok: hasField(RESULT_FIELDS[k]), fix: countField(RESULT_FIELDS[k]) > 1 ? 'Duplicate field names found on this site. Verify which field ID belongs to the current quality space; do not delete fields blindly.' : 'Add to the Outsourced defect case work type (context fields).' })),
    { group: 'Issue type', name: 'Vendor corrective action', ok: typeNames.some((n) => /^vendor corrective action$/i.test(n)), fix: 'Create Vendor corrective action as a standard work type.' },
    { group: 'Owners', name: 'Task owners by role', ok: ['sales', 'quality', 'purchasing'].every((r) => roles[r]?.accountId), fix: 'Pick owners in "Task owners by role" below (optional: empty = the person who creates the tasks).', optional: true },
    { group: 'Workflow', name: 'Closure validator on the "Done" transition', ok: null, fix: 'Edit workflow > Add rule > "TraceGap closure check" > transition to Done. Check manually: Jira does not let apps read team-managed workflow rules.' },
  ];
  return { items, ready: items.filter((i) => !i.optional && i.ok === false).length === 0 };
});

// ── 역할별 담당자 (전역 페이지) ──
resolver.define('getRoleSettings', async ({ payload }) => {
  const config = await getRoleConfig();
  if (!payload?.spaceKey) {
    const spaces = await listOwnerSpaces();
    return { spaces, spaceKey:spaces.some(s=>s.key===config.spaceKey) ? config.spaceKey : spaces.length===1 ? spaces[0].key : null, roleLabels:ROLES, roles:{}, users:[] };
  }
  const data = await listSpaceMembers(payload.spaceKey);
  const roles = await getRoles(data.space.key);
  return { ...data, roles, roleLabels:ROLES, configuredSpaceKey:config.spaceKey };
});

resolver.define('saveRoleSettings', async ({ payload }) => {
  const data = await listSpaceMembers(payload?.spaceKey);
  // Membership is re-checked using Jira; do not trust client-supplied names or cached users.
  const roles = validateOwners(payload?.roles, data.users, Object.keys(ROLES));
  await saveRoles(roles, data.space.key);
  return { ok:true };
});

export const handler = resolver.getDefinitions();
