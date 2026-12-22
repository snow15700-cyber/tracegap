// ②③ 사건 이슈 자동 분석
// 이슈 필드(현상, 불량·정상 상자)와 첨부한 MES 파일을 읽고 → 형식 검사 → 원인 후보 계산 → 댓글
import { createHash } from 'node:crypto';
import { buildDataset, findCauseCandidates, readCaseFields, readMesFiles, MES_SPECS } from './engine/index.js';
import { getRaw, getCase, saveCase } from './storage.js';
import { readIssue, readCsvAttachments, upsertComment, addComment, moveCaseToPhase } from './jira.js';

export const CASE_TYPE = /outsourced defect|외주\s*불량/i;
export const vendorFingerprint = (raw) => createHash('sha256').update(JSON.stringify(raw?.vendorRecords ?? [])).digest('hex');
export function caseInputFingerprint(issue) {
  const input = readCaseFields(issue.fields, issue.names);
  const attachments = (issue.fields?.attachment ?? []).filter(a => /\.csv$/i.test(a.filename));
  return JSON.stringify({ s: input.symptom, d: input.defectiveBoxes, g: input.goodBoxes, a: attachments.map(a => a.id) });
}

// 이 사건의 계산용 데이터: 공용 업체 기록 + 이 이슈에 첨부한 MES 파일 (없으면 공용 MES)
export function caseDataset(raw, caseMes) {
  return buildDataset({ ...raw, lots: [], outsourcing: [], shipments: [], ...(caseMes ?? {}) });
}

// source: 'event' (이슈 생성·수정 시 자동) | 'button' (패널 버튼)
export async function analyzeCase(issueKey, { source = 'button', mesMappings } = {}) {
  const issue = await readIssue(issueKey);
  const typeName = issue.fields?.issuetype?.name ?? '';
  const input = readCaseFields(issue.fields, issue.names);
  const isCase = CASE_TYPE.test(typeName);
  if (!isCase) return { skipped: 'not a case issue' };
  if (issue.fields?.status?.statusCategory?.key === 'done') return { skipped: 'case closed', error: 'Closed cases cannot be re-analyzed.' };

  const prev = (await getCase(issueKey)) ?? {};
  const csvAttachments = (issue.fields?.attachment ?? []).filter((a) => /\.csv$/i.test(a.filename));
  const fingerprint = caseInputFingerprint(issue);
  if (source === 'event') {
    if (prev.fingerprint === fingerprint) return { skipped: 'nothing changed' };
    if (prev.cause) {
      // 확정된 원인은 앱이 마음대로 바꾸지 않아요. 대신 다시 확인하라고 알려요.
      if (prev.fingerprint) {
        await addComment(issueKey, [`TraceGap: the case fields or MES files changed after ${prev.cause.batch} was confirmed. Press "Analyze from issue" in the TraceGap panel to re-check the candidates.`]);
      }
      await saveCase(issueKey, { ...prev, fingerprint, inputChanged: !!prev.fingerprint });
      return { skipped: 'cause already confirmed – warned' };
    }
  }

  // 자동 안내는 댓글 하나에 모아서 계속 고쳐 써요 (필드를 하나씩 채워도 댓글이 쌓이지 않게)
  let commentId = prev.statusCommentId ?? null;
  const say = async (lines) => { commentId = await upsertComment(issueKey, commentId, lines); return commentId; };

  // 1) 입력 확인
  const missing = [];
  if (!input.symptom) missing.push('Symptom');
  if (!input.defectiveBoxes.length) missing.push('Defective boxes');
  if (missing.length) {
    if (source === 'event') await say([`TraceGap: please fill ${missing.join(' and ')} on this issue. Analysis starts automatically when they are filled.`]);
    await saveCase(issueKey, { ...prev, fingerprint, issueInput: input, inputChanged: true, statusCommentId: commentId });
    return { ok: false, missing };
  }

  // 2) 첨부한 MES 파일 형식 검사
  let files;
  try { files = await readCsvAttachments(csvAttachments); }
  catch (e) {
    await saveCase(issueKey, { ...prev, fingerprint, inputChanged: true });
    return { ok: false, error: e.message };
  }
  const mappings = mesMappings ?? prev.mesMappings ?? {};
  const mesCheck = readMesFiles(files, mappings);
  if (!mesCheck.ok) {
    await say([
      'TraceGap: the attached MES file(s) have errors. Fix the file, attach it again, and analysis will re-run.',
      ...mesCheck.issues.slice(0, 15).map((i) => `• ${i.file}${i.row ? ` row ${i.row}` : ''}: ${i.message}`),
    ]);
    await saveCase(issueKey, { ...prev, fingerprint, issueInput: input, mesCheck, mesMappings: mappings, inputChanged: true, statusCommentId: commentId });
    return { ok: false, mesCheck };
  }

  // 2-1) MES 파일 3개가 다 붙었는지: 이 사건에 관련된 MES 자료로만 판단해요 (공용 자료로 대신하지 않아요)
  const missingMes = Object.entries(MES_SPECS).filter(([kind]) => !mesCheck.mes[kind]).map(([, s]) => s.label);
  if (missingMes.length) {
    await say([
      `TraceGap: waiting for MES files. Attach ${missingMes.join(', ')} (CSV) to this issue. Analysis starts automatically when all 3 are attached.`,
      mesCheck.files.length ? `Attached so far: ${mesCheck.files.map((f) => f.fileName).join(', ')}` : 'Attached so far: none',
    ]);
    await saveCase(issueKey, { ...prev, fingerprint, issueInput: input, mesCheck, mesMappings: mappings, inputChanged: true, statusCommentId: commentId });
    return { ok: false, missingMes };
  }

  // 3) 원인 후보 계산
  const raw = await getRaw();
  if (!raw?.vendorRecords?.length) {
    if (source === 'event') await say(['TraceGap: no vendor records yet. Upload them on the TraceGap page (Apps > TraceGap), then press "Analyze from issue" in the TraceGap panel.']);
    throw new Error('No vendor records yet. Upload them on the TraceGap page first.');
  }
  const ds = caseDataset(raw, mesCheck.mes);
  const overlap = input.defectiveBoxes.filter((b) => input.goodBoxes.includes(b));
  const absent = [...input.defectiveBoxes, ...input.goodBoxes].filter((box) => !ds.shipments.some((s) => s.box === box));
  if (overlap.length) {
    const error = `Box IDs cannot be both defective and good: ${overlap.join(', ')}`;
    await say([error]);
    await saveCase(issueKey, { ...prev, fingerprint, issueInput: input, mesCheck, mesMappings: mappings, inputChanged: true, statusCommentId: commentId });
    return { ok: false, error };
  }
  if (absent.length) {
    await say([`TraceGap: box IDs not found in attached shipments: ${absent.join(', ')}. Check the data before analysis.`]);
    await saveCase(issueKey, { ...prev, fingerprint, issueInput: input, mesCheck, mesMappings: mappings, inputChanged: true, statusCommentId: commentId });
    return { ok: false, error: `Box IDs not found in shipments: ${absent.join(', ')}` };
  }
  if (prev.cause &&
      (JSON.stringify(prev.caseMes) !== JSON.stringify(mesCheck.mes) ||
       JSON.stringify(prev.input) !== JSON.stringify({ symptom: input.symptom, defectiveBoxes: input.defectiveBoxes, goodBoxes: input.goodBoxes }))) {
    const error = 'Case evidence changed after the cause was confirmed. Restore the original evidence or open a new case; confirmed scope and actions must not be reused for different evidence.';
    await say([error]);
    await saveCase(issueKey, { ...prev, fingerprint, mesCheck, mesMappings: mappings, inputChanged: true, statusCommentId: commentId });
    return { ok: false, error };
  }
  const unknownProcesses = [...new Set(ds.outsourcing.map((r) => r.process))].filter((p) => !ds.config.processes.some((known) => known.id === p));
  if (unknownProcesses.length) {
    const error = `Unknown outsourcing process codes: ${unknownProcesses.join(', ')}. Use the configured process codes.`;
    await say([error]);
    await saveCase(issueKey, { ...prev, fingerprint, issueInput: input, mesCheck, mesMappings: mappings, inputChanged: true, statusCommentId: commentId });
    return { ok: false, error };
  }
  const symptomKnown = !!ds.symptomMap[input.symptom];
  const result = findCauseCandidates(ds, input);
  const top = result.candidates.slice(0, 3);
  const state = {
    ...prev, fingerprint, issueInput: input, mesCheck, mesMappings: mappings, caseMes: mesCheck.mes,
    input: { symptom: input.symptom, defectiveBoxes: input.defectiveBoxes, goodBoxes: input.goodBoxes },
    candidates: result.candidates, analyzedFingerprint: fingerprint, vendorFingerprint: vendorFingerprint(raw), analyzedAt: new Date().toISOString(), analyzedBy: source, inputChanged: false,
  };
  // Recurrence links are established only after a person confirms the cause.
  const usedMes = mesCheck.files.map((f) => `${f.fileName} (${f.rows} rows)`).join(', ');
  await say([
    top.length
      ? `TraceGap analysis: #1 ${top[0].processLabel} ${top[0].batch} (score ${top[0].score}, ${top[0].reasons.filter((r) => r.type !== 'good').length} reasons).`
      : 'TraceGap analysis: no candidate batch found. Check the box numbers and the attached MES files.',
    ...(top[0] ? top[0].reasons.map((r) => `  – ${r.text}`) : []),
    ...top.slice(1).map((c, i) => `#${i + 2} ${c.processLabel} ${c.batch} (score ${c.score})`),
    `Input: symptom ${input.symptom}${symptomKnown ? '' : ' (unknown symptom – all processes checked)'}, defective ${input.defectiveBoxes.join(', ')}${input.goodBoxes.length ? `, good ${input.goodBoxes.join(', ')}` : ''}.`,
    `MES files: ${usedMes}.`,
    ...(prev.cause && top[0] && top[0].batch !== prev.cause.batch ? [`Note: the confirmed cause is ${prev.cause.batch}, but the new #1 is ${top[0].batch}. Review the evidence before closing.`] : []),
    'Open the TraceGap panel on this issue to review the evidence and confirm the root cause.',
  ]);
  state.statusCommentId = commentId;
  await saveCase(issueKey, state);
  const workflow = !prev.cause && top.length ? await moveCaseToPhase(issueKey, 'prepare') : null;
  return { ok: true, candidates: result.candidates, workflow, state };
}
