// Jira에 하위 작업 만들기 (위치마다 하나씩)
import apiPkg, { route } from '@forge/api';

const api = apiPkg.asApp ? apiPkg : apiPkg.default;

// tasks에는 assignee(accountId), due(YYYY-MM-DD), extraText(업체 메일 문장 등)가 들어 있어요
export async function createActionTasks(parentKey, tasks) {
  const parent = await (await api.asApp().requestJira(route`/rest/api/3/issue/${parentKey}?fields=project`)).json();
  const projectId = parent.fields.project.id;
  // 프로젝트의 하위 작업 유형 찾기
  const types = await (await api.asApp().requestJira(route`/rest/api/3/issuetype/project?projectId=${projectId}`)).json();
  const subtask = types.find((t) => t.subtask);
  if (!subtask) throw new Error('This project has no sub-task issue type.');
  const keys = [];
  for (const t of tasks) {
    const text = [`Location: ${t.location}`, `Qty: ${t.qty}`, `LOT / sub-batch: ${t.lots.join(', ')}`, `Owner role: ${t.role}`, `Due: ${t.due}`,
      t.locationType === 'vendor' ? 'Attach the vendor quarantine photo to this sub-task, then mark it Done.' : 'Mark this sub-task Done when finished.',
      'Enter the confirmed quantity in the TraceGap panel of the parent issue.'].join('\n');
    const content = [{ type: 'paragraph', content: [{ type: 'text', text }] }];
    if (t.extraText) content.push({ type: 'codeBlock', content: [{ type: 'text', text: t.extraText }] });
    const body = {
      fields: {
        project: { id: projectId },
        parent: { key: parentKey },
        issuetype: { id: subtask.id },
        summary: `[Action] ${t.action} – ${t.location} (${t.qty.toLocaleString('en-US')} pcs)`,
        description: { type: 'doc', version: 1, content },
        duedate: t.due,
        ...(t.assignee ? { assignee: { accountId: t.assignee } } : {}),
      },
    };
    const post = (b) => api.asApp().requestJira(route`/rest/api/3/issue`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    let res = await post(body);
    let json = await res.json();
    // 담당자를 넣을 수 없는 사람이거나, 마감일 칸이 화면에 없으면 그 값만 빼고 다시 만들어요
    if (!res.ok && (json.errors?.assignee || json.errors?.duedate)) {
      if (json.errors.assignee) delete body.fields.assignee;
      if (json.errors.duedate) delete body.fields.duedate;
      res = await post(body);
      json = await res.json();
    }
    if (!res.ok && (json.errors?.parent || json.errors?.parentId)) {
      throw new Error('This issue cannot have sub-tasks (Epics and sub-tasks cannot). Change the issue type to Story or Task, then try again.');
    }
    if (!res.ok) throw new Error(`Create sub-task failed: ${JSON.stringify(json.errors ?? json)}`);
    keys.push(json.key);
  }
  return keys;
}

// 하위 작업의 실제 Jira 상태와 첨부파일 수를 읽어서 조치 작업 목록에 반영해요.
// done = Jira 상태 분류가 "완료(Done)", evidence = 첨부파일이 1개 이상
export async function syncTasksFromJira(tasks) {
  return Promise.all(
    (tasks ?? []).map(async (t) => {
      if (!t.jiraKey) return { ...t, done: false, evidence: false, jiraStatus: null, attachments: 0 };
      const res = await api.asApp().requestJira(route`/rest/api/3/issue/${t.jiraKey}?fields=status,attachment`);
      if (!res.ok) return { ...t, done: false, evidence: false, jiraStatus: 'not found', attachments: 0 };
      const { fields } = await res.json();
      const attachments = fields.attachment?.length ?? 0;
      return {
        ...t,
        jiraStatus: fields.status?.name ?? null,
        done: fields.status?.statusCategory?.key === 'done',
        attachments,
        evidence: attachments > 0,
      };
    }),
  );
}

// 사이트 사용자 목록 (역할별 담당자 고르기용). 사람 계정만.
export async function listUsers() {
  // 데모 사이트에는 가짜 사용자가 수백 명이라 100명씩 끝까지 읽어요 (최대 2,000명)
  const all = [];
  for (let startAt = 0; startAt < 2000; startAt += 100) {
    const res = await api.asApp().requestJira(route`/rest/api/3/users/search?startAt=${startAt}&maxResults=100`);
    if (!res.ok) { if (!all.length) throw new Error(`Could not read users (${res.status})`); break; }
    const page = await res.json();
    all.push(...page);
    if (page.length < 100) break;
  }
  // 지금 접속한 사람을 맨 위에
  let me = null;
  try { me = await (await api.asUser().requestJira(route`/rest/api/3/myself`)).json(); } catch { /* 없으면 생략 */ }
  const users = all.filter((u) => u.accountType === 'atlassian' && u.active)
    .map((u) => ({ accountId: u.accountId, displayName: u.displayName }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
  if (me?.accountId) {
    const rest = users.filter((u) => u.accountId !== me.accountId);
    return [{ accountId: me.accountId, displayName: me.displayName, me: true }, ...rest];
  }
  return users;
}

// 원인 확정을 이슈 기록에 남겨요: 댓글(확정한 사람 멘션) + 라벨(검색·필터용)
export async function recordConfirmation(issueKey, { cause, vendor, accountId, trace }) {
  const pctText = `${Math.round((trace?.traceRate ?? 0) * 1000) / 10}%`;
  const line = `Root cause confirmed: ${cause.processLabel ?? cause.process} ${cause.batch}${vendor ? ` (${vendor})` : ''}. ` +
    `Suspect qty ${trace?.suspectQty?.toLocaleString('en-US') ?? '-'} pcs, trace rate ${pctText}. Confirmed by `;
  const paragraph = [{ type: 'text', text: line }];
  if (accountId) paragraph.push({ type: 'mention', attrs: { id: accountId } });
  else paragraph.push({ type: 'text', text: 'unknown user' });
  paragraph.push({ type: 'text', text: '. Details: TraceGap panel.' });
  const comment = { body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: paragraph }] } };
  await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(comment) });

  // 라벨은 띄어쓰기를 못 써서 - 로 바꿔요 (예: vendor-Daehan-Heat-Treatment)
  const labels = ['tracegap', `cause-${cause.batch}`, ...(vendor ? [`vendor-${vendor}`] : [])].map((l) => l.replace(/\s+/g, '-'));
  await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ update: { labels: labels.map((l) => ({ add: l })) } }),
  });
}

// ── 사건 이슈 읽기 / 댓글 / 단계 이동 ──
const json = { 'Content-Type': 'application/json' };

// 필드 값 + 필드 이름 + 첨부 목록 + 이슈 유형
export async function readIssue(issueKey) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}?expand=names`);
  if (!res.ok) throw new Error(`Could not read ${issueKey} (${res.status})`);
  return res.json();
}

// 첨부한 CSV 파일 내용 읽기
export async function readCsvAttachments(attachments) {
  const out = [];
  for (const a of attachments ?? []) {
    if (!/\.csv$/i.test(a.filename) || a.size > 2_000_000) continue;
    const res = await api.asApp().requestJira(route`/rest/api/3/attachment/content/${a.id}`);
    if (res.ok) out.push({ id: a.id, fileName: a.filename, text: await res.text() });
  }
  return out;
}

// 댓글: lines = 글자 줄 목록. 줄 하나 = 문단 하나. 만든 댓글 id를 돌려줘요.
const commentBody = (lines) => JSON.stringify({ body: { type: 'doc', version: 1, content: lines.map((l) => ({ type: 'paragraph', content: l ? [{ type: 'text', text: l }] : [] })) } });

export async function addComment(issueKey, lines) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, { method: 'POST', headers: json, body: commentBody(lines) });
  return res.ok ? (await res.json()).id : null;
}

// TraceGap 상태 댓글은 이슈마다 하나만: 있으면 고치고, 없으면(지워졌으면) 새로 만들어요
export async function upsertComment(issueKey, commentId, lines) {
  if (commentId) {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment/${commentId}`, { method: 'PUT', headers: json, body: commentBody(lines) });
    if (res.ok) return commentId;
  }
  return addComment(issueKey, lines);
}

// 이름이 맞는 단계로 옮기기 (예: /분석|analy/i). 그런 단계가 없으면 아무것도 안 해요.
export async function moveToStatus(issueKey, patterns) {
  try {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`);
    if (!res.ok) return null;
    const { transitions } = await res.json();
    for (const re of patterns) {
      const t = transitions.find((x) => re.test(x.to?.name ?? '') || re.test(x.name ?? ''));
      if (t) {
        await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, { method: 'POST', headers: json, body: JSON.stringify({ transition: { id: t.id } }) });
        return t.to?.name ?? t.name;
      }
    }
  } catch (e) {
    console.warn('moveToStatus failed', e);
  }
  return null;
}

// ⑥ 계산 결과를 이슈 필드에 적어요 (필드 이름으로 찾아요. 없는 필드는 건너뛰어요)
export const RESULT_FIELDS = {
  causeBatch: /^(cause batch|원인\s*배치)$/i,
  suspectQty: /^(suspect qty|의심\s*수량)$/i,
  unverifiedQty: /^(unverified qty|미확인\s*수량)$/i,
  traceRate: /^(trace rate|추적률)/i,
};

export async function writeResultFields(issueKey, values) {
  const issue = await readIssue(issueKey);
  const fields = {};
  for (const [key, re] of Object.entries(RESULT_FIELDS)) {
    if (values[key] === undefined) continue;
    const id = Object.entries(issue.names ?? {}).find(([, name]) => re.test(name))?.[0];
    if (!id) continue;
    const current = issue.fields?.[id];
    if (current === values[key]) continue; // 같은 값이면 다시 안 써요
    fields[id] = values[key];
  }
  if (!Object.keys(fields).length) return { written: 0 };
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}?notifyUsers=false`, { method: 'PUT', headers: json, body: JSON.stringify({ fields }) });
  if (!res.ok) console.warn('writeResultFields failed', res.status, await res.text());
  return { written: res.ok ? Object.keys(fields).length : 0 };
}

// JQL로 TraceGap 사건 찾기 (전역 페이지 현황판)
export async function searchCases(jql) {
  const res = await api.asApp().requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=summary,status,duedate,assignee&maxResults=50`);
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  return (await res.json()).issues ?? [];
}

// ── ⑦⑧ 후속 이슈와 이슈 연결 ──
// 이슈 연결 ("관련됨 / Relates"). 이미 연결돼 있으면 건너뛰어요.
export async function linkIssues(fromKey, toKey) {
  const issue = await (await api.asApp().requestJira(route`/rest/api/3/issue/${fromKey}?fields=issuelinks`)).json();
  const already = (issue.fields?.issuelinks ?? []).some((l) => l.inwardIssue?.key === toKey || l.outwardIssue?.key === toKey);
  if (already) return false;
  const types = (await (await api.asApp().requestJira(route`/rest/api/3/issueLinkType`)).json()).issueLinkTypes ?? [];
  const type = types.find((t) => /relate/i.test(t.name)) ?? types[0];
  const res = await api.asApp().requestJira(route`/rest/api/3/issueLink`, {
    method: 'POST', headers: json, body: JSON.stringify({ type: { name: type.name }, inwardIssue: { key: toKey }, outwardIssue: { key: fromKey } }),
  });
  return res.ok;
}

// 일반 이슈 만들기 (하위 작업이 아닌 것). 유형은 작업 → 스토리 순서로 찾아요.
export async function createIssue(projectId, { summary, text, assignee, due, labels = [], parentKey = null, preferType = null }) {
  const types = await (await api.asApp().requestJira(route`/rest/api/3/issuetype/project?projectId=${projectId}`)).json();
  const preferred = preferType ? types.find((t) => !t.subtask && t.hierarchyLevel === 0 && preferType.test(t.name)) : null;
  const pick = parentKey
    ? types.find((t) => t.subtask)
    : preferred ?? types.find((t) => !t.subtask && t.hierarchyLevel === 0 && /^(task|작업)$/i.test(t.name)) ?? types.find((t) => !t.subtask && t.hierarchyLevel === 0 && /story|스토리/i.test(t.name)) ?? types.find((t) => !t.subtask && t.hierarchyLevel === 0);
  if (!pick) throw new Error('No usable issue type in this project.');
  const body = {
    fields: {
      project: { id: projectId }, issuetype: { id: pick.id }, summary, labels,
      description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
      ...(parentKey ? { parent: { key: parentKey } } : {}),
      ...(due ? { duedate: due } : {}),
      ...(assignee ? { assignee: { accountId: assignee } } : {}),
    },
  };
  const post = () => api.asApp().requestJira(route`/rest/api/3/issue`, { method: 'POST', headers: json, body: JSON.stringify(body) });
  let res = await post();
  let out = await res.json();
  if (!res.ok && (out.errors?.assignee || out.errors?.duedate || out.errors?.labels)) {
    for (const f of ['assignee', 'duedate', 'labels']) if (out.errors[f]) delete body.fields[f];
    res = await post(); out = await res.json();
  }
  if (!res.ok) throw new Error(`Create issue failed: ${JSON.stringify(out.errors ?? out)}`);
  return out.key;
}

// ── ④ 설정 점검 (전역 페이지) ──
export async function listFieldNames() {
  const res = await api.asApp().requestJira(route`/rest/api/3/field`);
  if (!res.ok) return [];
  return (await res.json()).map((f) => f.name);
}

export async function listIssueTypeNames() {
  const res = await api.asApp().requestJira(route`/rest/api/3/issuetype`);
  if (!res.ok) return [];
  return (await res.json()).map((t) => t.name);
}

// 패널의 "Close case" 버튼: 완료 단계로 옮겨요. 종결 검사기가 막으면 그 이유를 돌려줘요.
export async function closeIssueAsUser(issueKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`);
  if (!res.ok) throw new Error(`Could not read transitions (${res.status})`);
  const { transitions } = await res.json();
  const t = transitions.find((x) => x.to?.statusCategory?.key === 'done');
  if (!t) throw new Error('No transition to a Done status from here.');
  const post = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, { method: 'POST', headers: json, body: JSON.stringify({ transition: { id: t.id } }) });
  if (post.ok) return { ok: true, status: t.to?.name };
  const body = await post.json().catch(() => ({}));
  return { ok: false, message: [...(body.errorMessages ?? []), ...Object.values(body.errors ?? {})].join(' ') || `Blocked (${post.status})` };
}

export async function issueStatus(issueKey) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}?fields=status`);
  if (!res.ok) return null;
  const st = (await res.json()).fields?.status;
  return st ? { name: st.name, category: st.statusCategory?.key } : null;
}
