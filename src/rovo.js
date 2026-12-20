// ⑤ Rovo 과거 사례 검색 액션
// payload에는 Rovo가 대화에서 뽑은 값(vendor, process, symptom)이 들어와요. 비어 있을 수 있어요.
import { getPastCases } from './storage.js';

export async function searchPastCases(payload) {
  const cases = await getPastCases();
  const has = (field, q) => !q || String(field ?? '').toLowerCase().includes(String(q).toLowerCase());
  const hits = cases.filter((c) => has(c.vendor, payload?.vendor) && has(c.process, payload?.process) && has(c.symptom, payload?.symptom));
  return { count: hits.length, cases: hits };
}
