// ⑨ 이슈 오른쪽 TraceGap 칸: 패널을 열지 않아도 사건 상태를 한눈에
import { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import { n, pct } from './format.js';

export default function ContextSummary() {
  const [s, setS] = useState(null);
  useEffect(() => { invoke('getSummary').then(setS); }, []);
  if (!s) return <div className="ctx">Loading…</div>;
  const rows = [
    ['Status', s.status.label],
    s.cause ? ['Root cause', `${s.cause}${s.vendor ? ` (${s.vendor})` : ''}`] : s.top ? ['Top candidate', s.top] : null,
    s.suspectQty != null && ['Suspect qty', n(s.suspectQty)],
    s.unverified != null && ['Unverified qty', n(s.unverified), s.unverified ? 'bad' : 'good'],
    s.traceRate != null && ['Trace rate', pct(s.traceRate)],
    s.totalTasks != null && ['Action tasks', `${s.totalTasks - s.openTasks} / ${s.totalTasks} done`, s.openTasks ? 'bad' : 'good'],
    s.closureOk != null && ['Closure', s.closureOk ? 'Allowed' : 'Blocked', s.closureOk ? 'good' : 'bad'],
    s.linked.length > 0 && ['Same batch as', s.linked.join(', ')],
    s.capaKey && ['Corrective action', s.capaKey],
  ].filter(Boolean);
  return (
    <div className="ctx">
      {rows.map(([k, v, cls]) => <div key={k} className="ctx-row"><span>{k}</span><b className={cls ?? ''}>{v}</b></div>)}
      {!s.cause && <p className="hint">Open the TraceGap panel below to review and confirm the cause.</p>}
    </div>
  );
}
