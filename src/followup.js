// ⑦ 종결 후 업체 시정조치 이슈 / ⑧ 같은 배치 사건 연결
import { dueDate } from './engine/index.js';
import { getCase, saveCase, getRoles } from './storage.js';
import { readIssue, searchCases, linkIssues, addComment, createIssue } from './jira.js';

// ⑧ 같은 원인 배치(라벨 cause-HT-101)를 가진, 아직 안 끝난 다른 사건 이슈와 연결해요
export async function linkSameBatchCases(issueKey, batch) {
  if (!batch) return [];
  const label = `cause-${batch}`.replace(/\s+/g, '-');
  const others = (await searchCases(`labels = "${label}" AND key != ${issueKey} AND statusCategory != Done ORDER BY created ASC`)).map((i) => i.key);
  const linked = [];
  for (const other of others) {
    if (await linkIssues(issueKey, other)) {
      linked.push(other);
      await addComment(other, [`TraceGap: ${issueKey} has the same cause batch ${batch}. It may be the same root cause – the two issues are now linked so they are not investigated twice.`]);
    }
  }
  if (linked.length) await addComment(issueKey, [`TraceGap: linked to ${linked.join(', ')} – same cause batch ${batch}. Check them together.`]);
  return linked;
}

// ⑦ 사건이 "완료"가 되면 업체 시정조치 이슈(30일) + 효과 확인 하위 작업(90일)을 만들어요. 한 번만.
export async function createCorrectiveAction(issueKey) {
  const state = await getCase(issueKey);
  if (!state?.cause || state.capaKey) return null;
  const issue = await readIssue(issueKey);
  if (issue.fields?.status?.statusCategory?.key !== 'done') return null;
  const projectId = issue.fields.project.id;
  const roles = await getRoles();
  const { batch, processLabel, vendor } = state.cause;
  const who = vendor ?? 'vendor';

  // 먼저 표시해서, 이벤트가 두 번 와도 두 번 만들지 않게
  await saveCase(issueKey, { ...state, capaKey: 'creating' });
  try {
    const capaKey = await createIssue(projectId, {
      summary: `[CAPA] Vendor corrective action – ${who} (${processLabel ?? ''} ${batch})`.replace(/\s+\)/, ')'),
      preferType: /corrective|capa|시정/i,
      text: [
        `Source case: ${issueKey} (closed). Root cause: ${processLabel ?? ''} batch ${batch} at ${who}.`,
        `Suspect qty ${state.trace?.suspectQty?.toLocaleString('en-US') ?? '-'} pcs, trace rate ${Math.round((state.trace?.traceRate ?? 0) * 1000) / 10}%.`,
        'Ask the vendor for an 8D / corrective action report: root cause of the process deviation, permanent fix, and how they will keep batch records traceable.',
        'Due in 30 days. Effectiveness check: inspect the next 3 lots from this vendor (sub-task, due in 90 days).',
      ].join('\n'),
      assignee: roles.purchasing?.accountId, due: dueDate(30),
      labels: ['tracegap', 'tracegap-capa', ...(vendor ? [`vendor-${vendor}`.replace(/\s+/g, '-')] : [])],
    });
    const checkKey = await createIssue(projectId, {
      parentKey: capaKey,
      summary: `[Verification] Inspect next 3 lots from ${who}`,
      text: `Inspect the next 3 lots processed by ${who} (${processLabel ?? ''}). Attach the inspection results, then mark Done.`,
      assignee: roles.quality?.accountId, due: dueDate(90),
    });
    await linkIssues(capaKey, issueKey);
    await addComment(issueKey, [`TraceGap: case closed. Vendor corrective action ${capaKey} created (due ${dueDate(30)}), with effectiveness check ${checkKey} (due ${dueDate(90)}).`]);
    await saveCase(issueKey, { ...(await getCase(issueKey)), capaKey, capaCheckKey: checkKey });
    return capaKey;
  } catch (e) {
    await saveCase(issueKey, { ...(await getCase(issueKey)), capaKey: null });
    throw e;
  }
}
