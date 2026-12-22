// ③ 이슈를 만들거나 고치면 Jira가 이 함수를 불러요 (manifest의 trigger)
// 사건 이슈(유형 "Outsourced defect case" 또는 Symptom 필드가 있는 이슈)만 분석해요.
// 필드를 하나씩 채우거나 파일을 여러 개 붙이면 이벤트가 연달아 와요.
// 그래서 8초 기다렸다가, 그사이 더 새 이벤트가 없을 때만 한 번 분석해요.
import { kvs } from '@forge/kvs';
import { analyzeCase } from './analyze.js';
import { createCorrectiveAction } from './followup.js';

const WAIT_MS = 8000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function onIssueEvent(event) {
  const key = event?.issue?.key;
  if (!key) return;
  // Closure from Jira's status menu/board must not wait for the analysis debounce.
  // A durable claim shared with the resolver prevents duplicate creation.
  try {
    const capa = await createCorrectiveAction(key);
    if (capa) { console.log('TraceGap CAPA created after Jira closure.'); return; }
  } catch (e) {
    console.error('TraceGap CAPA follow-up needs reconciliation', e);
    return;
  }
  const token = `${Date.now()}-${Math.random()}`;
  await kvs.set(`pending:${key}`, token);
  await sleep(WAIT_MS);
  if ((await kvs.get(`pending:${key}`)) !== token) return; // 더 새 이벤트가 이어서 처리해요
  try {
    // ⑦ 완료로 옮겨진 사건이면 시정조치 이슈 (원인 확정된 사건만, 한 번만)
    const capa = await createCorrectiveAction(key);
    if (capa) { console.log(`TraceGap CAPA ${capa} for ${key}`); return; }
    const r = await analyzeCase(key, { source: 'event' });
    if (r?.skipped) console.log(`TraceGap skip ${key}: ${r.skipped}`);
  } catch (e) {
    console.error(`TraceGap analyze ${key} failed`, e);
  } finally {
    await kvs.delete(`pending:${key}`).catch(() => {});
  }
}
