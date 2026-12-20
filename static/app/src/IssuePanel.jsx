// 사건 패널 (Jira 이슈 패널): 원인 후보 → 확정 → 영향 범위 → 조치 작업 → 종결 검사
import { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import LotGraph from './LotGraph.jsx';
import { n, pct, CLASS_LABEL } from './format.js';

const SYMPTOMS = ['fracture', 'low_hardness', 'rust', 'coating_peel', 'mixed_parts', 'dimension_escape'];
const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);

export default function IssuePanel() {
  const [state, setState] = useState(null);
  const [symptom, setSymptom] = useState('fracture');
  const [defective, setDefective] = useState('BOX-001, BOX-005');
  const [good, setGood] = useState('BOX-009');
  const [candidates, setCandidates] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [mailFor, setMailFor] = useState(null); // 업체 메일 문장을 펼친 위치
  const [copied, setCopied] = useState(false);

  const [roles, setRoles] = useState({});
  const [roleLabels, setRoleLabels] = useState({});
  const applyState = (st) => {
    setState(st);
    setCandidates(st?.candidates ?? null);
    if (st?.input) { // 이슈 필드에서 읽은 값으로 입력칸 채우기
      setSymptom(st.input.symptom || 'fracture');
      setDefective((st.input.defectiveBoxes ?? []).join(', '));
      setGood((st.input.goodBoxes ?? []).join(', '));
    }
  };
  useEffect(() => { invoke('getCase').then((r) => { applyState(r.state); setRoles(r.roles ?? {}); setRoleLabels(r.roleLabels ?? {}); }); }, []);

  const run = async (label, fn) => {
    setBusy(label); setError('');
    try { return await fn(); } catch (e) { setError(e.message ?? String(e)); } finally { setBusy(''); }
  };
  const input = { symptom, defectiveBoxes: list(defective), goodBoxes: list(good) };
  const analyze = () => run('analyze', async () => {
    const r = await invoke('analyzeFromIssue');
    applyState(r.state);
    if (r.missing) setError(`Fill ${r.missing.join(' and ')} on this issue first.`);
    if (r.missingMes) setError(`Attach ${r.missingMes.join(', ')} to this issue first.`);
  });
  const find = () => run('find', async () => setCandidates((await invoke('findCandidates', input)).candidates));
  const confirm = (c) => run('confirm', async () => setState(await invoke('confirmCause', { process: c.process, batch: c.batch, ...input })));
  const createTasks = () => run('tasks', async () => setState(await invoke('createTasks')));
  const refresh = () => run('refresh', async () => setState(await invoke('refreshTasks')));
  const updateTask = (location, changes) => run('update', async () => { const r = await invoke('updateTask', { location, changes }); setState((s) => ({ ...s, ...r })); });

  const copyMail = async (text) => {
    try { await navigator.clipboard.writeText(text); }
    catch { const el = document.getElementById('vendor-mail'); el?.select(); document.execCommand('copy'); }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const trace = state?.trace;
  return (
    <div className="panel">
      {error && <div className="msg error">{error}</div>}

      <section>
        <h3>1. Find cause candidates</h3>
        <p className="hint">Runs automatically when this case issue is created: reads Symptom, Defective boxes, Good boxes and the attached MES files.</p>
        {state?.analyzedAt && (
          <div className="msg">
            Analyzed {new Date(state.analyzedAt).toLocaleString()} from issue fields · MES files: {state.mesCheck?.files?.map((f) => f.fileName).join(', ') || 'none'}
          </div>
        )}
        {state?.inputChanged && state?.cause && (
          <div className="msg warn">The case fields or MES files changed after {state.cause.batch} was confirmed. Press "Analyze from issue" to re-check.</div>
        )}
        {state?.linkedCases?.length > 0 && (
          <div className="msg warn">Same cause batch as open case(s) {state.linkedCases.join(', ')} – linked in Jira. Check them together.</div>
        )}
        {state?.mesCheck && !state.mesCheck.ok && (
          <div className="msg error">
            MES file errors – fix and attach again:
            <ul>{state.mesCheck.issues.map((i, k) => <li key={k}>{i.file}{i.row ? ` row ${i.row}` : ''}: {i.message}</li>)}</ul>
          </div>
        )}
        <div className="row">
          <button onClick={analyze} disabled={!!busy}>{busy === 'analyze' ? 'Analyzing…' : 'Analyze from issue'}</button>
        </div>
        <details className="manual">
          <summary>Or enter input by hand (uses the shared MES data on the TraceGap page)</summary>
        <div className="form">
          <label>Symptom <select value={symptom} onChange={(e) => setSymptom(e.target.value)}>{SYMPTOMS.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Defective boxes <input value={defective} onChange={(e) => setDefective(e.target.value)} /></label>
          <label>Good boxes <input value={good} onChange={(e) => setGood(e.target.value)} /></label>
          <button onClick={find} disabled={!!busy}>{busy === 'find' ? 'Searching…' : 'Find candidates'}</button>
        </div>
        </details>
        {candidates?.map((c, i) => (
          <div key={c.process + c.batch} className={`card ${state?.cause?.batch === c.batch ? 'confirmed' : ''}`}>
            <div className="card-head">
              <strong>#{i + 1} {c.processLabel} {c.batch}</strong> <span className="score">score {c.score}</span>
              <button onClick={() => confirm(c)} disabled={!!busy}>{state?.cause?.batch === c.batch ? 'Confirmed ✓' : `Confirm ${c.batch} as root cause`}</button>
            </div>
            <ul>{c.reasons.map((r, j) => <li key={j} className={`reason-${r.type}`}>{r.text}</li>)}</ul>
          </div>
        ))}
      </section>

      {trace && (
        <section>
          <h3>2. Impact scope</h3>
          <div className="kpis">
            <div><b>{n(trace.riskQty)}</b><span>passed {trace.cause.batch}</span></div>
            <div><b>{n(trace.suspectQty)}</b><span>suspect total</span></div>
            <div className="orange"><b>{n(trace.precisionLossExtra)}</b><span>extra checks (precision loss)</span></div>
            <div><b>{pct(trace.traceRate)}</b><span>trace rate</span></div>
            <div className="grey"><b>{n(trace.unknownQty)}</b><span>unknown</span></div>
          </div>
          {state.lotMethod && (
            <div className="msg warn">
              LOT-based check ({state.lotMethod.checkedLots.join(', ')}, {n(state.lotMethod.checkedQty)} pcs) looks complete,
              but catches only <b>{pct(state.lotMethod.actualRate)}</b> of risky parts. Missed {n(state.lotMethod.missedRisk)}, unnecessary {n(state.lotMethod.unnecessaryChecks)}.
            </div>
          )}
          <LotGraph graph={trace.graph} />
          <div className="legend">{Object.entries(CLASS_LABEL).map(([k, v]) => <span key={k} className={`chip chip-${k}`}>{v}</span>)}</div>
          {trace.warnings.map((w, i) => <div key={i} className={`msg ${w.code}`}>{w.message}</div>)}
        </section>
      )}

      {state?.tasks && (
        <section>
          <h3>3. Action tasks & closure</h3>
          <p className="hint">Mark each sub-task Done in Jira. Vendor sub-tasks need a quarantine photo attached.</p>
          <div className="row">
            <button onClick={createTasks} disabled={!!busy || state.tasks.some((t) => t.jiraKey)}>Create Jira sub-tasks</button>
            <button className="secondary" onClick={refresh} disabled={!!busy}>{busy === 'refresh' ? 'Checking…' : 'Refresh from Jira'}</button>
          </div>
          <table>
            <thead><tr><th>Task</th><th>Location</th><th>Qty</th><th>Owner</th><th>Due</th><th>Confirmed</th><th>Jira status</th><th>Evidence</th></tr></thead>
            <tbody>
              {state.tasks.map((t) => (
                <tr key={t.location}>
                  <td>{t.jiraKey ? `${t.jiraKey} ` : ''}{t.action}</td>
                  <td>{t.location}</td>
                  <td>{n(t.qty)}</td>
                  <td>{t.jiraKey ? (t.assigneeName ?? 'You') : `${roleLabels[t.role] ?? t.role} · ${roles[t.role]?.displayName ?? 'you'}`}</td>
                  <td>{t.due ?? `${t.dueDays}d`}</td>
                  <td><input type="number" defaultValue={t.confirmedQty} onBlur={(e) => updateTask(t.location, { confirmedQty: Number(e.target.value) })} /></td>
                  <td className={t.done ? 'st-done' : 'st-open'}>{t.jiraKey ? (t.jiraStatus ?? '…') : 'not created'}</td>
                  <td>
                    {t.locationType === 'vendor' ? (t.evidence ? `📎 ${t.attachments}` : 'missing') : '–'}
                    {t.vendorEmail && <button className="secondary small" onClick={() => setMailFor(mailFor === t.location ? null : t.location)}>Vendor email</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {mailFor && (() => {
            const t = state.tasks.find((x) => x.location === mailFor);
            return (
              <div className="mail">
                <p className="hint">{t.location} has no Jira account. Copy this text and send it by email.</p>
                <textarea id="vendor-mail" readOnly rows={14} value={t.vendorEmail} />
                <button onClick={() => copyMail(t.vendorEmail)}>{copied ? 'Copied ✓' : 'Copy email text'}</button>
              </div>
            );
          })()}
          {state.closure && (
            <div className={`msg ${state.closure.ok ? 'ok' : 'error'}`}>
              {state.closure.ok ? 'Case ready to close' : `Closure blocked: ${state.closure.reasons.join(' / ')}`}
            </div>
          )}
          {state.capaKey && state.capaKey !== 'creating' && (
            <div className="msg ok">Case closed. Vendor corrective action {state.capaKey} (30 days) and effectiveness check {state.capaCheckKey} (90 days) were created.</div>
          )}
        </section>
      )}
    </div>
  );
}
