// ④ 종결 차단: Jira 워크플로 검사기 (Preview 모듈)
// 사건을 "완료"로 옮길 때 Jira가 이 함수를 불러요. result=false면 이동이 막혀요.
// 워크플로 편집 화면에서 "완료(Done)"로 가는 전환에 이 검사기를 붙여야 해요.
// 하위 작업이 Jira에서 "완료"인지, 업체 하위 작업에 증빙 첨부가 있는지 직접 확인해요.
import { getCase, saveCase } from './storage.js';
import { checkClosure } from './engine/index.js';
import { syncTasksFromJira, readIssue } from './jira.js';
import { CASE_TYPE, caseInputFingerprint } from './analyze.js';

export async function validate({ issue }) {
  const state = await getCase(issue.key);
  if (!state?.cause) {
    // 외주 불량 사건인데 원인을 아직 확정하지 않았으면 막아요. 다른 이슈(하위 작업 등)는 통과.
    let typeName = '';
    try { typeName = (await readIssue(issue.key)).fields?.issuetype?.name ?? ''; } catch { /* 읽기 실패 시 아래 기준만 */ }
    if (CASE_TYPE.test(typeName) || state?.candidates || state?.issueInput) {
      return { result: false, errorMessage: 'TraceGap: cannot close yet. Confirm the root cause batch in the TraceGap panel first.' };
    }
    return { result: true };
  }
  if (state.inputChanged || !state.tasks?.length) return { result: false, errorMessage: 'TraceGap: evidence changed or no action tasks exist. Review the case before closing.' };
  try {
    if (caseInputFingerprint(await readIssue(issue.key)) !== (state.analyzedFingerprint ?? state.fingerprint)) return { result: false, errorMessage: 'TraceGap: issue fields or MES attachments changed. Review the case before closing.' };
  } catch { return { result: false, errorMessage: 'TraceGap: current case evidence could not be verified. Try again.' }; }
  const tasks = await syncTasksFromJira(state.tasks);
  const check = checkClosure(tasks);
  await saveCase(issue.key, { ...state, tasks, closure: check });
  if (check.ok) return { result: true };
  return { result: false, errorMessage: `TraceGap: cannot close yet. ${check.reasons.join(' / ')}` };
}
