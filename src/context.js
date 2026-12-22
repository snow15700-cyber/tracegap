// ⑨ 이슈 오른쪽 "TraceGap" 칸의 상태 표시 (패널을 열지 않아도 보여요)
import { getCase } from './storage.js';

export function caseStatus(state) {
  if (!state) return { label: 'Not analyzed', type: 'default' };
  if (state.capaProgress === 'failed') return { label: 'Closed · CAPA needs review', type: 'removed' };
  if (state.capaProgress === 'creating' || state.capaKey === 'creating') return { label: 'Closed · CAPA pending', type: 'inprogress' };
  if (state.capaKey && state.capaKey !== 'creating') return { label: `Closed · CAPA ${state.capaKey}`, type: 'success' };
  if (!state.cause) {
    if (state.mesCheck && !state.mesCheck.ok) return { label: 'MES file error', type: 'removed' };
    if (state.candidates?.length) return { label: `Confirm cause · #1 ${state.candidates[0].batch}`, type: 'new' };
    return { label: 'Waiting for input', type: 'default' };
  }
  if (state.inputChanged) return { label: 'Evidence changed · review required', type: 'removed' };
  if (state.closure?.ok) return { label: `${state.cause.batch} · ready to close`, type: 'success' };
  const unverified = state.closure?.unverified ?? state.trace?.suspectQty ?? 0;
  return { label: `${state.cause.batch} · ${unverified.toLocaleString('en-US')} pcs open`, type: unverified ? 'inprogress' : 'moved' };
}

export async function issueContextStatus(payload) {
  const key = payload?.extension?.issue?.key ?? payload?.issue?.key ?? payload?.context?.extension?.issue?.key;
  if (!key) console.warn('issueContextStatus: no issue key in payload', Object.keys(payload ?? {}));
  const state = key ? await getCase(key) : null;
  return { status: { type: 'lozenge', value: caseStatus(state) } };
}
