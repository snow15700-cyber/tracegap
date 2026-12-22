// Forge 저장소(KVS) 읽기·쓰기. 키 이름을 한곳에 모아 둬요.
// 🔶 기획서 7장: Forge SQL로 바꿀 수 있지만 MVP는 KVS로 시작해요.
import { kvs } from '@forge/kvs';
import sample from './generated/sample-data.js';

export const KEYS = {
  raw: 'data:raw', // 올린 파일 전체 (lots, outsourcing, shipments, vendorRecords, symptomMap, processConfig)
  history: 'data:history', // 업체 기록 수정 이력
  caseOf: (issueKey) => `case:${issueKey}`, // 사건별 상태 (원인 확정, 추적 결과, 조치 작업)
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
  return raw;
}

export async function loadSample() {
  const { pastCases, ...raw } = sample;
  await saveRaw(raw);
  await kvs.set(KEYS.pastCases, pastCases);
  return raw;
}

export async function getCase(issueKey) {
  return (await kvs.get(KEYS.caseOf(issueKey))) ?? null;
}

export async function saveCase(issueKey, value) {
  await kvs.set(KEYS.caseOf(issueKey), { ...value, updatedAt: new Date().toISOString() });
}

export async function getPastCases() {
  return (await kvs.get(KEYS.pastCases)) ?? sample.pastCases;
}

export async function addHistory(entry) {
  const list = (await kvs.get(KEYS.history)) ?? [];
  list.push({ ...entry, at: new Date().toISOString() });
  await kvs.set(KEYS.history, list.slice(-500));
}
// 참고: KVS 값 하나는 크기 제한(약 240KB)이 있어요. 데이터가 커지면 파일별로 키를 나누세요.

export async function getRoles() {
  return (await kvs.get(KEYS.roles)) ?? {};
}

export async function saveRoles(roles) {
  await kvs.set(KEYS.roles, roles);
}

export async function getHistory() {
  return (await kvs.get(KEYS.history)) ?? [];
}
