// ⑦ 종결 후 업체 시정조치 이슈 / ⑧ 같은 배치 사건 연결
import { dueDate } from './engine/index.js';
import { getCase, getRoles, claimCapa, saveCapaProgress } from './storage.js';
import { readIssue, searchCases, linkIssues, addComment, createIssue } from './jira.js';

// ⑧ 같은 원인 배치(라벨 cause-HT-101)를 가진, 아직 안 끝난 다른 사건 이슈와 연결해요
export async function linkSameBatchCases(issueKey, cause) {
  const batch = cause?.batch;
  if (!batch) return [];
  const label = `cause-${batch}`.replace(/[^a-zA-Z0-9_.-]/g, '-');
  const project = issueKey.split('-').slice(0, -1).join('-');
  const others = (await searchCases(`project = ${project} AND labels = tracegap AND labels = "${label}" AND labels not in (tracegap-test, tracegap-capa) AND key != ${issueKey} ORDER BY created ASC`)).map((i) => i.key);
  const linked = [];
  for (const other of others) {
    const prior = await getCase(other);
    if (prior?.cause?.batch !== batch || prior.cause.process !== cause.process || prior.cause.vendor !== cause.vendor) continue;
    if (await linkIssues(issueKey, other)) {
      linked.push(other);
      await addComment(other, [`TraceGap: ${issueKey} has the same cause batch ${batch}. It may be the same root cause – the two issues are now linked so they are not investigated twice.`]);
    }
  }
  if (linked.length) await addComment(issueKey, [`TraceGap: linked to ${linked.join(', ')} – same cause batch ${batch}. Check them together.`]);
  return linked;
}

// ⑦ 사건이 "완료"가 되면 업체 시정조치 이슈(30일) + 효과 확인 하위 작업(90일)을 만들어요. 한 번만.
export async function createCorrectiveAction(issueKey, { transitionConfirmed = false } = {}) {
  const state = await getCase(issueKey);
  if (!state?.cause || state.capaKey || state.capaProgress) return null;
  const issue = await readIssue(issueKey);
  if (!transitionConfirmed && issue.fields?.status?.statusCategory?.key !== 'done') return null;
  const projectId = issue.fields.project.id;
  const roles = await getRoles(issue.fields.project.key ?? issueKey.split('-').slice(0,-1).join('-'));
  const { batch, processLabel, vendor } = state.cause;
  const who = vendor ?? 'vendor';

  // Atomic, durable claim: a panel close and a Jira update can arrive together.
  if (!await claimCapa(issueKey)) return null;
  const progress = { status: 'creating', startedAt: new Date().toISOString() };
  try {
    const capaKey = await createIssue(projectId, {
      summary: `[CAPA] Vendor corrective action – ${who} (${processLabel ?? ''} ${batch})`.replace(/\s+\)/, ')'),
      preferType: /^vendor corrective action$/i,
      text: [
        `Source case: ${issueKey} (closed). Root cause: ${processLabel ?? ''} batch ${batch} at ${who}.`,
        `Suspect qty ${state.trace?.suspectQty?.toLocaleString('en-US') ?? '-'} pcs, trace rate ${Math.round((state.trace?.traceRate ?? 0) * 1000) / 10}%.`,
        'Ask the vendor for an 8D / corrective action report: root cause of the process deviation, permanent fix, and how they will keep batch records traceable.',
        'Due in 30 days. Effectiveness check: inspect the next 3 lots from this vendor (sub-task, due in 90 days).',
      ].join('\n'),
      assignee: roles.purchasing?.accountId, due: dueDate(30),
      labels: ['tracegap', 'tracegap-capa', ...(vendor ? [`vendor-${vendor}`.replace(/\s+/g, '-')] : [])],
    });
    if (typeof capaKey !== 'string' || !capaKey) throw new Error('CAPA creation response could not be verified.');
    progress.capaKey = capaKey;
    await saveCapaProgress(issueKey, progress);
    // Link the known CAPA immediately, even if creating its verification later fails.
    const linked = await linkIssues(capaKey, issueKey);
    if (!linked) {
      const links = (await readIssue(capaKey)).fields?.issuelinks ?? [];
      if (!links.some(l => l.inwardIssue?.key === issueKey || l.outwardIssue?.key === issueKey)) {
        throw new Error('CAPA was created but its source-case link could not be verified.');
      }
    }
    const checkKey = await createIssue(projectId, {
      parentKey: capaKey,
      summary: `[Verification] Inspect next 3 lots from ${who}`,
      text: `Inspect the next 3 lots processed by ${who} (${processLabel ?? ''}). Attach the inspection results, then mark Done.`,
      assignee: roles.quality?.accountId, due: dueDate(90),
    });
    if (typeof checkKey !== 'string' || !checkKey) throw new Error('Verification creation response could not be verified.');
    progress.checkKey = checkKey;
    progress.status = 'complete';
    await saveCapaProgress(issueKey, progress);
    try {
      await addComment(issueKey, [`TraceGap: case closed. Vendor corrective action ${capaKey} created (due ${dueDate(30)}), with effectiveness check ${checkKey} (due ${dueDate(90)}).`]);
    } catch { console.warn('TraceGap CAPA created, but source comment failed.'); }
    return capaKey;
  } catch (e) {
    // Do not clear a claim or discard acknowledged Jira keys after partial/ambiguous writes.
    // A second execution must not create duplicates; an administrator can reconcile.
    try { await saveCapaProgress(issueKey, { ...progress, status: 'failed' }); }
    catch { console.warn('TraceGap CAPA outcome could not be persisted; claim retained.'); }
    throw e;
  }
}
