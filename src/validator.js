// ④ 종결 차단: Jira 워크플로 검사기 (Preview 모듈)
// 사건을 "완료"로 옮길 때 Jira가 이 함수를 불러요. result=false면 이동이 막혀요.
// 워크플로 편집 화면에서 "완료(Done)"로 가는 전환에 이 검사기를 붙여야 해요.
// 하위 작업이 Jira에서 "완료"인지, 업체 하위 작업에 증빙 첨부가 있는지 직접 확인해요.
import { getCase, saveCase } from './storage.js';
import { checkClosure } from './engine/index.js';
import { syncTasksFromJira } from './jira.js';

export async function validate({ issue }) {
  const state = await getCase(issue.key);
  if (!state?.cause) return { result: true }; // TraceGap을 안 쓴 사건은 막지 않아요
  const tasks = await syncTasksFromJira(state.tasks);
  const check = checkClosure(tasks);
  await saveCase(issue.key, { ...state, tasks, closure: check });
  if (check.ok) return { result: true };
  return { result: false, errorMessage: `TraceGap: cannot close yet. ${check.reasons.join(' / ')}` };
}
