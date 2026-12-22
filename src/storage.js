// Forge 저장소(KVS) 읽기·쓰기. 키 이름을 한곳에 모아 둬요.
// 🔶 기획서 7장: Forge SQL로 바꿀 수 있지만 MVP는 KVS로 시작해요.
import { kvs } from '@forge/kvs';
import sample from './generated/sample-data.js';
import { scopeRoles } from './engine/space-members.js';

export const KEYS = {
  raw: 'data:raw', // 올린 파일 전체 (lots, outsourcing, shipments, vendorRecords, symptomMap, processConfig)
  history: 'data:history', // 업체 기록 수정 이력
  caseOf: (issueKey) => `case:${issueKey}`, // 사건별 상태 (원인 확정, 추적 결과, 조치 작업)
  capaOf: (issueKey) => `followup:${issueKey}`, // Durable per-case creation claim and outcome
  pastCases: 'data:pastCases', // Rovo가 검색하는 종결 사례
  roles: 'settings:roles', // 역할별 담당자 { sales: {accountId, displayName}, ... }
};

export async function getRaw() {
  return (await kvs.get(KEYS.raw)) ?? null;
}

export async function saveRaw(raw) {
  await kvs.set(KEYS.raw, raw);
}

// 처음 쓸 때 쓰는 기본값 (공정 설정·증상표 등). 저장하지 않아요.
export function defaultRaw() {
  const { pastCases, ...raw } = sample;
  return { ...raw, lots: [], outsourcing: [], shipments: [], vendorRecords: [] };
}

export async function getCase(issueKey) {
  const state = (await kvs.get(KEYS.caseOf(issueKey))) ?? null;
  if (!state?.cause) return state;
  const followup = await kvs.get(KEYS.capaOf(issueKey));
  if (!followup) return state; // Preserve existing v3 records.
  return {
    ...state,
    capaKey: followup.capaKey ?? (followup.status === 'creating' ? 'creating' : null),
    capaCheckKey: followup.checkKey ?? null,
    capaProgress: followup.status,
  };
}

// Claim is atomic across concurrent resolver and trigger invocations, not a read-then-write lock.
// Keep the record, even after an uncertain failure: never recreate Jira issues blindly.
export async function claimCapa(issueKey) {
  const key = KEYS.capaOf(issueKey);
  try {
    await kvs.set(key, { status: 'creating', startedAt: new Date().toISOString() }, { keyPolicy: 'FAIL_IF_EXISTS' });
    return true;
  } catch (error) {
    if (await kvs.get(key)) return false;
    throw error;
  }
}

export async function saveCapaProgress(issueKey, progress) {
  await kvs.set(KEYS.capaOf(issueKey), progress);
}

export async function saveCase(issueKey, value) {
  await kvs.set(KEYS.caseOf(issueKey), { ...value, updatedAt: new Date().toISOString() });
}

export async function getPastCases() {
  return (await kvs.get(KEYS.pastCases)) ?? [];
}

export async function addHistory(entry) {
  const list = (await kvs.get(KEYS.history)) ?? [];
  list.push({ ...entry, at: new Date().toISOString() });
  await kvs.set(KEYS.history, list.slice(-500));
}
// 참고: KVS 값 하나는 크기 제한(약 240KB)이 있어요. 데이터가 커지면 파일별로 키를 나누세요.

export async function getRoleConfig() {
  const raw = (await kvs.get(KEYS.roles)) ?? {};
  return { spaceKey:raw._spaceKey ?? null, roles:scopeRoles(raw) };
}
export async function getRoles(spaceKey) {
  return scopeRoles((await kvs.get(KEYS.roles)) ?? {}, spaceKey);
}
export async function saveRoles(roles, spaceKey) {
  await kvs.set(KEYS.roles, { ...roles, _spaceKey:spaceKey });
}

export async function getHistory() {
  return (await kvs.get(KEYS.history)) ?? [];
}
