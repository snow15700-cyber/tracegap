// 사건 패널 (Jira 이슈 패널)
// 위: 항상 보이는 요약 4칸 / 아래: 탭 3개 (원인 분석 · 영향범위 · 조치와 종결)
import { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import LotGraph from './LotGraph.jsx';
import { n, pct, CLASS_LABEL } from './format.js';
import { caseStage } from './ui-state.js';

const TABS = [['cause', 'Cause analysis'], ['impact', 'Impact scope'], ['actions', 'Actions & closure']];

// 처음 열 때 보여 줄 탭: 원인 미확정 → 원인 분석, 하위 작업 전 → 영향범위, 그 뒤 → 조치
const defaultTab = (st) => (!st?.cause ? 'cause' : st.tasks?.some((t) => t.jiraKey) ? 'actions' : 'impact');

export default function IssuePanel() {
  const [state, setState] = useState(null);
  const [status, setStatus] = useState(null); // Jira 이슈 상태 {name, category}
  const [tab, setTab] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [workflowWarning, setWorkflowWarning] = useState('');
  const [roles, setRoles] = useState({});
  const [roleLabels, setRoleLabels] = useState({});

  const applyState = setState;
  useEffect(() => {
    invoke('getCase').then((r) => {
      applyState(r.state); setStatus(r.status); setRoles(r.roles ?? {}); setRoleLabels(r.roleLabels ?? {});
      setTab(defaultTab(r.state));
    }).catch((e) => { setError(e.message); setTab('cause'); });
  }, []);

  const run = async (label, fn) => {
    setBusy(label); setError(''); setNotice(''); setWorkflowWarning('');
    try { return await fn(); } catch (e) { setError(e.message ?? String(e)); } finally { setBusy(''); }
  };
  const actions = {
    analyze: (mesMappings) => run('analyze', async () => {
      const r = await invoke('analyzeFromIssue', mesMappings ? { mesMappings } : {});
      applyState(r.state);
      if (r.status) setStatus(r.status);
      if (r.workflow?.warning) setWorkflowWarning(r.workflow.warning);
      if (r.missing) setError(`Fill ${r.missing.join(' and ')} on this issue first.`);
      if (r.error) setError(r.error);
      if (r.missingMes) setError(`Attach ${r.missingMes.join(', ')} to this issue first.`);
    }),
    confirm: (c) => run('confirm', async () => { const r = await invoke('confirmCause', { process: c.process, batch: c.batch }); setState(r); if (r.jiraStatus) setStatus(r.jiraStatus); if (r.workflow?.warning) setWorkflowWarning(r.workflow.warning); setTab('impact'); }),
    createTasks: () => run('tasks', async () => { const r=await invoke('createTasks');setState(r);if(r.jiraStatus)setStatus(r.jiraStatus);if(r.workflow?.warning)setWorkflowWarning(r.workflow.warning);setTab('actions'); }),
    refresh: () => run('refresh', async () => {const r=await invoke('refreshTasks');setState(r);if(r.jiraStatus)setStatus(r.jiraStatus);if(r.workflow?.warning)setWorkflowWarning(r.workflow.warning);}),
    updateTask: (location, changes) => run('update', async () => { const r = await invoke('updateTask', { location, changes }); setState((s) => ({ ...s, ...r })); }),
    closeCase: () => run('close', async () => {
      const r = await invoke('closeCase');
      setStatus(r.status); if (r.state) setState(r.state);
      if (r.ok) {
        if (r.followupWarning) setWorkflowWarning(r.followupWarning);
        if (r.state?.capaKey && r.state?.capaCheckKey && r.state?.capaProgress !== 'failed') {
          setNotice(`Case closed. CAPA ${r.state.capaKey} and verification ${r.state.capaCheckKey} created.`);
        } else {
          setNotice('Case closed. Refresh to confirm the follow-up status.');
        }
      } else setError(r.message);
    }),
  };

  if (!tab) return <div className="panel">Loading…</div>;
  const closed = status?.category === 'done';
  const locked = closed || state?.inputChanged || !!state?.tasks?.some((t) => t.jiraKey); // 하위 작업을 만든 뒤에는 원인을 바꾸지 않아요

  return (
    <div className="panel">
      {error && <div className="msg error">{error}</div>}
      {notice && <div className="msg ok">{notice}</div>}
      {workflowWarning && <div className="msg warn" role="status">{workflowWarning}</div>}
      <Summary state={state} status={status} busy={busy} />
      <div className="tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      {tab === 'cause' && (
        <CauseTab state={state} busy={busy} locked={locked} closed={closed} actions={actions} />
      )}
      {tab === 'impact' && <ImpactTab state={state} busy={busy} actions={actions} />}
      {tab === 'actions' && <ActionsTab state={state} closed={closed} busy={busy} actions={actions} roles={roles} roleLabels={roleLabels} />}
    </div>
  );
}

// ── 항상 보이는 요약 4칸 ──
function Summary({ state, status, busy }) {
  const trace = state?.trace;
  const cause = state?.cause;
  const top = state?.candidates?.[0];
  const unverified = state?.closure?.unverified ?? trace?.suspectQty;
  const stage = caseStage(state, status, busy);
  // 분석 전: 빈 카드 대신 한 줄 안내
  if (!cause && !top && status?.category !== 'done') {
    return (
      <div className="msg info empty-state">
        <b>{stage}.</b>{' '}
        {stage === 'No candidate found' ? 'Check the box IDs and the attached MES files.' : stage === 'Analyzing…' ? 'Reading the issue and calculating candidates.' : stage === 'Review evidence' || stage.startsWith('Check') ? 'Review the evidence, fields and any file errors below, then analyze again.' : <>Fill <i>Symptom</i> and <i>Defective boxes</i> on this issue and attach the 3 MES files. TraceGap analyzes automatically, or press "Analyze from issue" below.</>}
        {status?.name && <div className="hint">Jira status: {status.name}</div>}
      </div>
    );
  }
  return (
    <div className="summary">
      <div className={`sum ${cause ? 'sum-strong' : 'sum-wait'}`}>
        <span>{cause ? 'Confirmed cause' : 'Top candidate'}</span>
        <b>{cause ? `${cause.batch}` : top ? top.batch : '–'}</b>
        <small>{cause ? `${cause.processLabel ?? cause.process}${cause.vendor ? ` · ${cause.vendor}` : ''}` : top ? 'not confirmed yet' : 'waiting for analysis'}</small>
      </div>
      <div className="sum">
        <span>Suspect total</span>
        <b>{trace ? `${n(trace.suspectQty)}` : '–'}</b>
        <small>{trace ? `initial trace rate ${pct(trace.traceRate)}` : 'after confirmation'}</small>
      </div>
      <div className={`sum ${trace ? (unverified ? 'sum-bad' : 'sum-good') : ''}`}>
        <span>Unverified now</span>
        <b>{trace ? n(unverified) : '–'}</b>
        <small>{trace ? `quantity verified ${trace.suspectQty > 0 ? pct(Math.max(0, Math.min(1, 1 - unverified / trace.suspectQty))) : '–'}` : ' '}</small>
      </div>
      <div className={`sum ${status?.category === 'done' ? 'sum-good' : state?.closure?.ok && !state?.inputChanged ? 'sum-good' : ''}`}>
        <span>Case status</span>
        <b className="stage-label">{stage}</b>
        <small>{status?.name ? `Jira status: ${status.name}` : 'Jira status unavailable'}</small>
      </div>
    </div>
  );
}

// ── 탭 1: 원인 분석 ──
function CauseTab({ state, busy, locked, closed, actions }) {
  const [open, setOpen] = useState(null); // 근거를 펼친 후보
  const candidates = state?.candidates ?? [];
  const nDef = state?.input?.defectiveBoxes?.length ?? 0;
  const nGood = state?.input?.goodBoxes?.length ?? 0;
  return (
    <section>
      <div className="row between">
        <p className="hint">
          {state?.analyzedAt
            ? <>From issue fields · MES files: {state.mesCheck?.files?.map((f) => f.fileName).join(', ') || 'none'} · {new Date(state.analyzedAt).toLocaleString()}</>
            : 'Runs automatically when the case issue gets its fields and 3 MES files.'}
        </p>
        <button className="secondary" onClick={() => actions.analyze()} disabled={!!busy || closed}>{busy === 'analyze' ? 'Analyzing…' : 'Analyze from issue'}</button>
      </div>
      {state?.inputChanged && state?.cause && <div className="msg warn">The case fields or MES files changed after {state.cause.batch} was confirmed. Restore the confirmed evidence or create a new case if its scope changed, then re-check.</div>}
      {state?.linkedCases?.length > 0 && <div className="msg warn">Same cause batch as open case(s) {state.linkedCases.join(', ')} – linked in Jira. Check them together.</div>}
      {state?.mesCheck && !state.mesCheck.ok && (
        <div className="msg error">MES file errors – fix and attach again:
          <ul>{state.mesCheck.issues.map((i, k) => <li key={k}>{i.file}{i.row ? ` row ${i.row}` : ''}: {i.message}</li>)}</ul>
        </div>
      )}
      {candidates.length > 0 && !state?.cause && !state?.inputChanged && <div className="msg info"><b>Analysis complete.</b> Review the candidates and confirm the cause to calculate the affected quantity.</div>}
      {candidates.length > 0 && (
        <table className="compare">
          <thead><tr><th>#</th><th>Batch</th><th>Defective boxes passed</th><th>Good boxes passed</th><th>Warning signs</th><th></th></tr></thead>
          <tbody>
            {candidates.map((c, i) => {
              const signals = c.reasons.filter((r) => r.type === 'signal').length;
              const isCause = state?.cause?.batch === c.batch;
              return [
                <tr key={c.batch} className={`candidate-row ${isCause ? 'row-selected' : ''}`}>
                  <td className="candidate-rank">{i + 1}</td>
                  <td className="candidate-batch"><button className="linkish" onClick={() => setOpen(open === c.batch ? null : c.batch)} aria-expanded={open === c.batch}>{open === c.batch ? '▾' : '▸'} <b>{c.batch}</b> <span className="hint">{c.processLabel}</span></button></td>
                  <td data-label="Defective boxes" className={`candidate-metric candidate-defect ${c.defectHits + c.possibleHits === nDef && nDef ? 'good-text' : ''}`}>{c.defectHits + c.possibleHits} / {nDef || '–'}{c.possibleHits ? ' *' : ''}</td>
                  <td data-label="Good boxes" className={`candidate-metric candidate-good ${c.goodHits ? 'warn-text' : ''}`}>{c.goodHits} / {nGood || '–'}</td>
                  <td data-label="Warnings" className={`candidate-metric candidate-signs ${signals ? 'bad-text' : ''}`}>{signals}</td>
                  <td className="candidate-action">
                    {isCause
                      ? <span className="lozenge success">Confirmed</span>
                      : <button onClick={() => actions.confirm(c)} disabled={!!busy || locked} title={locked ? 'Action sub-tasks already exist for the confirmed cause.' : ''}>Confirm</button>}
                  </td>
                </tr>,
                open === c.batch && (
                  <tr key={`${c.batch}-why`} className="why"><td></td><td colSpan={5}><ul>{c.reasons.map((r, j) => <li key={j} className={`reason-${r.type}`}>{r.text}</li>)}</ul></td></tr>
                ),
              ];
            })}
          </tbody>
        </table>
      )}
      {candidates.length > 0 && <p className="hint">Ranked by: defective boxes that passed the batch, minus good boxes that also passed, plus warning signs in vendor records. * = through a rejoined batch.</p>}
      {state?.mesCheck?.documents?.length > 0 && <MesMappings key={JSON.stringify(state.mesCheck.documents)} documents={state.mesCheck.documents} saved={state.mesMappings} busy={busy} onAnalyze={actions.analyze} />}

    </section>
  );
}

// Unrecognized columns are never estimated; the operator can bind them explicitly.
const MES_COLUMNS = {
  lots: ['lot','part_no','qty_produced','heat_no','produced_date'],
  outsourcing: ['lot','process','vendor','qty_out','qty_in','date_out','date_in'],
  shipments: ['box','lot','customer','qty','sub_batch','ship_date'],
};
function MesMappings({ documents, saved, busy, onAnalyze }) {
  const [maps, setMaps] = useState(() => Object.fromEntries(documents.map(d => [d.fileName, {kind: saved?.[d.fileName]?.kind ?? d.kind ?? '', columns: {...d.byField, ...saved?.[d.fileName]?.columns}}])));
  const update = (name, value) => setMaps(m => ({ ...m, [name]: value }));
  const all = { ...saved, ...maps };
  return <details className="manual">
    <summary>Review or correct MES column mapping</summary>
    <p className="hint">Automatic matches are shown below. Map only columns with the same meaning. Unrelated CSV evidence can be ignored.</p>
    {documents.map(d => {
      const m = maps[d.fileName];
      return <div className="mapping-card" key={d.fileName}>
        <b>{d.fileName}</b>
        <label>File type <select value={m.kind} onChange={e => update(d.fileName, { kind: e.target.value, columns: {} })}>
          <option value="">Select type</option><option value="lots">MES lots</option><option value="outsourcing">MES outsourcing</option><option value="shipments">MES shipments</option><option value="ignore">Unrelated evidence</option>
        </select></label>
        {(MES_COLUMNS[m.kind] ?? []).map(c => <label key={c}>{c}<select value={m.columns[c] ?? ''} onChange={e => update(d.fileName, { ...m, columns: {...m.columns, [c]: e.target.value} })}>
          <option value="">Not mapped</option>{d.headers.map(h => <option key={h} value={h}>{h}</option>)}
        </select></label>)}
      </div>;
    })}
    <button disabled={!!busy || documents.some(d => !maps[d.fileName]?.kind)} onClick={() => onAnalyze(all)}>Apply mapping and analyze</button>
  </details>;
}

// ── 탭 2: 영향범위 ──
function ImpactTab({ state, busy, actions }) {
  const trace = state?.trace;
  if (!trace) return <section><p className="hint">Confirm a root cause batch in "Cause analysis" to see where the affected parts are now.</p></section>;
  // 위치별 수량 (Unknown은 맨 아래)
  const byLoc = new Map();
  for (const l of trace.lines) byLoc.set(l.location, { qty: (byLoc.get(l.location)?.qty ?? 0) + l.qty, type: l.locationType });
  const locs = [...byLoc.entries()].sort((a, b) => (a[1].type === 'unknown') - (b[1].type === 'unknown') || b[1].qty - a[1].qty);
  const max = Math.max(...locs.map(([, v]) => v.qty), 1);
  const lot = state.lotMethod;
  return (
    <section>
      <h4>Where the parts are now</h4>
      <div className="bars">
        {locs.map(([loc, v]) => (
          <div key={loc} className="bar-row">
            <span className="bar-label">{loc}</span>
            <Bar ratio={v.qty / max} cls={`bar-fill bar-${v.type}`} />
            <span className="bar-val">{n(v.qty)}</span>
          </div>
        ))}
      </div>
      {lot && (
        <div className="compare-box">
          <div className="cmp-old">
            <span>LOT-only check ({lot.checkedLots.join(', ')})</span>
            <b>{pct(lot.actualRate)}</b>
            <small>of risky parts found · {n(lot.missedRisk)} missed · {n(lot.unnecessaryChecks)} checked for nothing</small>
          </div>
          <div className="cmp-new">
            <span>TraceGap</span>
            <b>{n(trace.suspectQty)} pcs</b>
            <small>to verify, incl. {n(trace.precisionLossExtra)} extra because batches were rejoined · trace rate {pct(trace.traceRate)}</small>
          </div>
        </div>
      )}
      {lot?.missedRisk > 0 && <div className="msg warn strong">{n(lot.missedRisk)} risky pcs would be missed by a LOT-only check.</div>}
      <details className="graph-details">
        <summary><h4>Batch path</h4> <span className="hint">(click to show the process graph)</span></summary>
        <div className="graph-scroll"><LotGraph graph={trace.graph} /></div>
        <div className="legend">{Object.entries(CLASS_LABEL).map(([k, v]) => <span key={k} className={`chip chip-${k}`}>{v}</span>)}</div>
      </details>
      {trace.warnings.map((w, i) => <div key={i} className={`msg ${w.code}`}>{w.message}</div>)}
      {!state.tasks?.every((t) => t.jiraKey) && (
        <div className="row"><button onClick={actions.createTasks} disabled={!!busy || state.inputChanged || state.tasksCreationUncertain}>{busy === 'tasks' ? 'Creating…' : 'Create action sub-tasks'}</button></div>
      )}
    </section>
  );
}

// ── 탭 3: 조치와 종결 ──
function ActionsTab({ state, closed, busy, actions, roles, roleLabels }) {
  const [mailFor, setMailFor] = useState(null);
  const [copied, setCopied] = useState(false);
  const tasks = state?.tasks;
  if (!tasks) return <section><p className="hint">Confirm a root cause batch first.</p></section>;
  const created = tasks.some((t) => t.jiraKey);
  const allCreated = tasks.length>0 && tasks.every(t=>t.jiraKey);
  const total = tasks.reduce((s, t) => s + t.qty, 0);
  const verified = tasks.reduce((s, t) => s + Math.min(t.qty, t.confirmedQty ?? 0), 0);
  const vendorTasks = tasks.filter((t) => t.locationType === 'vendor');
  const conditions = [
    ['Root cause confirmed', !!state.cause],
    ['Evidence unchanged', !state.inputChanged],
    ['Action sub-tasks created', allCreated],
    ['All sub-tasks Done in Jira', allCreated && tasks.every((t) => t.done)],
    ['Vendor evidence attached', vendorTasks.every((t) => t.evidence)],
    ['Unverified quantity is 0', (state.closure?.unverified ?? total) === 0],
  ];
  const copyMail = async (text) => {
    try { await navigator.clipboard.writeText(text); } catch { const el = document.getElementById('vendor-mail'); el?.select(); document.execCommand('copy'); }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  const mailTask = tasks.find((t) => t.location === mailFor);
  // 미완료 조치를 위로
  const sorted = created ? [...tasks].sort((a, b) => (a.done === b.done ? 0 : a.done ? 1 : -1)) : tasks;
  // 다음에 할 일: 처음으로 안 된 조건
  const firstOpen = tasks.find((t) => !t.done);
  const vendorMissing = vendorTasks.find((t) => !t.evidence);
  const NEXT = {
    'Evidence unchanged': 'Review the current issue fields and MES attachments in Cause analysis.',
    'Root cause confirmed': 'Confirm a cause batch in the "Cause analysis" tab.',
    'Action sub-tasks created': 'Press "Create action sub-tasks".',
    'All sub-tasks Done in Jira': `Finish ${firstOpen?.jiraKey ?? 'the open sub-tasks'}${firstOpen ? ` (${firstOpen.location})` : ''} and mark it Done in Jira, then press "Refresh from Jira".`,
    'Vendor evidence attached': `Attach the vendor photo or report to ${vendorMissing?.jiraKey ?? 'the vendor sub-task'}, then press "Refresh from Jira".`,
    'Unverified quantity is 0': 'Enter the verified quantity for each location in the table above.',
  };
  const nextStep = conditions.find(([, ok]) => !ok)?.[0];
  return (
    <section>
      {closed
        ? <div className="msg ok strong">Case closed.{state.capaKey && state.capaKey !== 'creating' ? ` Vendor corrective action ${state.capaKey} (30 days).` : ''}{state.capaCheckKey ? ` Effectiveness check ${state.capaCheckKey} (90 days).` : ''}</div>
        : state.inputChanged ? <div className="msg warn strong">Evidence changed — closure blocked.</div> : state.closure?.ok
          ? <div className="msg ok strong">Ready to close – all conditions met.</div>
          : <div className="msg warn strong">Closure blocked · {n(state.closure?.unverified ?? total)} pcs unverified</div>}

      {closed && state.capaProgress === 'failed' && <div className="msg warn">Follow-up creation could not be completed or verified. Check existing CAPA/verification work items before any retry.</div>}
      {closed && (state.capaProgress === 'creating' || state.capaKey === 'creating') && <div className="msg warn">Follow-up creation is in progress or its result is unconfirmed. Refresh to verify; do not create a duplicate.</div>}
      {closed && !state.capaKey && !state.capaProgress && <div className="msg warn">No CAPA is recorded yet. Refresh and check linked work items.</div>}

      <div className="verify">
        <div className="row between"><b>Verified quantity</b><span>{n(verified)} / {n(total)} pcs ({pct(total ? verified / total : 0)})</span></div>
        <Bar ratio={total ? verified / total : 0} cls="progress-fill" height={10} />
      </div>

      {state.tasksCreationUncertain && <div className="msg warn">A creation response could not be verified. Check Jira sub-tasks and contact the app administrator before retrying.</div>}
      <div className="row">
        {!allCreated && !closed && <button onClick={actions.createTasks} disabled={!!busy || state.inputChanged || state.tasksCreationUncertain}>{busy === 'tasks' ? 'Creating…' : 'Create action sub-tasks'}</button>}
        {created && <button className="secondary" onClick={actions.refresh} disabled={!!busy}>{busy === 'refresh' ? 'Checking…' : 'Refresh from Jira'}</button>}
      </div>
      <div className="table-scroll tasks-table">
        <table>
          <thead><tr><th>Action</th><th>Location</th><th>Required</th><th>Verified</th><th>Owner</th><th>Due</th><th>Status</th><th>Evidence</th></tr></thead>
          <tbody>
            {sorted.map((t) => (
              <tr key={t.location} className={created && !t.done ? 'row-open' : ''}>
                <td>{t.jiraKey ? <b>{t.jiraKey} </b> : null}{t.action}</td>
                <td>{t.location}</td>
                <td>{n(t.qty)}</td>
                <td><input type="number" aria-label={`Verified qty at ${t.location}`} defaultValue={t.confirmedQty} disabled={closed} onBlur={(e) => actions.updateTask(t.location, { confirmedQty: Number(e.target.value) })} /></td>
                <td>{t.jiraKey ? (t.assigneeName ?? 'You') : `${roleLabels[t.role] ?? t.role ?? '–'} · ${roles[t.role]?.displayName ?? 'you'}`}</td>
                <td className="nowrap">{t.due ? String(t.due).slice(5) : (t.dueDays != null ? `+${t.dueDays}d` : '–')}</td>
                <td>{t.jiraKey ? <span className={`lozenge ${t.done ? 'success' : 'inprogress'}`}>{t.jiraStatus ?? '…'}</span> : <span className="hint">not created</span>}</td>
                <td>
                  {t.locationType === 'vendor' ? (t.evidence ? `📎 ${t.attachments}` : <span className="bad-text">missing</span>) : '–'}
                  {t.vendorEmail && <button className="secondary small" onClick={() => setMailFor(mailFor === t.location ? null : t.location)}>Email</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mailTask && (
        <div className="mail">
          <p className="hint">{mailTask.location} has no Jira account. Copy this text and send it by email.</p>
          <textarea id="vendor-mail" readOnly rows={14} value={mailTask.vendorEmail} />
          <button onClick={() => copyMail(mailTask.vendorEmail)}>{copied ? 'Copied ✓' : 'Copy email text'}</button>
        </div>
      )}

      <h4>Closure conditions</h4>
      <ul className="conditions">
        {conditions.map(([label, ok]) => <li key={label} className={ok ? 'good-text' : 'bad-text'}>{ok ? '✓' : '✗'} {label}</li>)}
      </ul>
      {!closed && nextStep && <div className="msg info next-step"><b>Next:</b> {NEXT[nextStep]}</div>}
      {!closed && (
        <button onClick={actions.closeCase} disabled={!!busy || !state.closure?.ok || state.inputChanged} title={state.closure?.ok ? '' : state.closure?.reasons?.join(' / ')}>
          {busy === 'close' ? 'Closing…' : 'Close case'}
        </button>
      )}
    </section>
  );
}

// 막대 하나 (SVG: Forge 보안 정책 때문에 style 속성 대신 width 속성으로 그려요)
function Bar({ ratio, cls, height = 16 }) {
  const w = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <svg className="bar-svg" width="100%" height={height} viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="100" height={height} rx="3" className="bar-bg" />
      <rect x="0" y="0" width={w} height={height} rx="3" className={cls} />
    </svg>
  );
}
