// 현황판 + 데이터 올리기 (Jira 전역 페이지)
import { useEffect, useState } from 'react';
import { invoke, router } from '@forge/bridge';

// 업체 기록만 여기에 올려요 (계속 쌓이는 자료). MES 파일은 사건 이슈마다 첨부해요.
const FILES = [{ kind: 'vendor_records', label: 'Vendor records (standard form)' }];
const MES_TEMPLATES = [
  { kind: 'mes_lots', label: 'MES lots' },
  { kind: 'mes_outsourcing', label: 'MES outsourcing' },
  { kind: 'mes_shipments', label: 'MES shipments' },
];

export default function GlobalPage() {
  const [summary, setSummary] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => invoke('getDataSummary').then(setSummary);
  useEffect(() => { refresh(); }, []);

  const upload = async (kind, file) => {
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      setResult({ kind, ...(await invoke('uploadCsv', { kind, text, fileName: file.name })) });
      refresh();
    } catch (e) { setResult({ kind, ok: false, issues: [{ level: 'error', message: e.message }] }); }
    finally { setBusy(false); }
  };
  // 역할별 담당자: 하위 작업을 만들 때 이 사람에게 배정돼요
  const [roleData, setRoleData] = useState(null);
  const [roles, setRoles] = useState({});
  const [rolesSaved, setRolesSaved] = useState(false);
  useEffect(() => { invoke('getRoleSettings').then((r) => { setRoleData(r); setRoles(r.roles ?? {}); }); }, []);
  const pickRole = (role, accountId) => {
    const u = roleData.users.find((x) => x.accountId === accountId);
    setRoles((r) => ({ ...r, [role]: u ?? null })); setRolesSaved(false);
  };
  const saveRolesNow = async () => { await invoke('saveRoleSettings', { roles }); setRolesSaved(true); };

  // 설정 점검표
  const [setup, setSetup] = useState(null);
  const loadSetup = () => invoke('setupCheck').then(setSetup).catch(() => setSetup(null));
  useEffect(() => { loadSetup(); }, []);

  // 사건 현황판 (JQL: labels = tracegap)
  const [cases, setCases] = useState(null);
  const loadCases = () => invoke('listCases').then(setCases).catch((e) => setCases({ error: e.message, rows: [] }));
  useEffect(() => { loadCases(); }, []);
  const pct1 = (r) => (r == null ? '–' : `${Math.round(r * 1000) / 10}%`);
  const num = (v) => (v == null ? '–' : v.toLocaleString('en-US'));

  const loadSample = async () => { setBusy(true); await invoke('loadSampleData'); setBusy(false); refresh(); };

  return (
    <div className="page">
      <h2>TraceGap – outsourced process data</h2>
      {setup && (
        <section>
          <h3>Setup check {setup.ready ? <span className="st-done">✓ ready</span> : <span className="warn-text">– action needed</span>}</h3>
          <details open={!setup.ready}>
            <summary className="hint">{setup.items.filter((i) => i.ok === true).length} of {setup.items.length} items OK. Click to {setup.ready ? 'show' : 'hide'} details.</summary>
            <table>
              <tbody>
                {setup.items.map((i) => (
                  <tr key={i.name}>
                    <td className={i.ok === true ? 'st-done' : i.ok === false ? (i.optional ? 'st-open' : 'warn-text') : 'st-open'}>{i.ok === true ? '✓' : i.ok === false ? (i.optional ? '○' : '✗') : '?'}</td>
                    <td>{i.group}</td><td>{i.name}</td><td className="hint">{i.ok === true ? '' : i.fix}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="secondary" onClick={loadSetup}>Check again</button>
          </details>
        </section>
      )}
      <section>
        <h3>Cases</h3>
        <p className="hint">
          Jira search: <code>{cases?.jql ?? 'labels = tracegap'}</code>{' '}
          <a href="#" onClick={(e) => { e.preventDefault(); router.open(`/issues/?jql=${encodeURIComponent(cases?.jql ?? 'labels = tracegap')}`); }}>Open in Jira search</a>
        </p>
        {cases?.error && <div className="msg error">{cases.error}</div>}
        {cases?.rows?.length ? (
          <table>
            <thead><tr><th>Issue</th><th>Summary</th><th>Status</th><th>Cause</th><th>Suspect</th><th>Unverified</th><th>Trace rate</th><th>Open tasks</th><th>Follow-up</th></tr></thead>
            <tbody>
              {cases.rows.map((c) => (
                <tr key={c.key}>
                  <td><a href="#" onClick={(e) => { e.preventDefault(); router.open(`/browse/${c.key}`); }}>{c.key}</a></td>
                  <td>{c.summary}</td>
                  <td className={c.statusCategory === 'done' ? 'st-done' : 'st-open'}>{c.status}</td>
                  <td>{c.cause ?? '–'}</td>
                  <td>{num(c.suspectQty)}</td>
                  <td className={c.unverified ? 'warn-text' : ''}>{num(c.unverified)}</td>
                  <td>{pct1(c.traceRate)}</td>
                  <td>{c.openTasks}</td>
                  <td>{[c.capaKey && `CAPA ${c.capaKey}`, c.linked?.length && `linked ${c.linked.join(', ')}`].filter(Boolean).join(' · ') || '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p>{cases ? 'No TraceGap cases yet. Confirm a root cause on a case issue to see it here.' : 'Loading…'}</p>}
        <button className="secondary" onClick={loadCases}>Refresh</button>
      </section>
      <section>
        <h3>Data status</h3>
        {summary?.loaded
          ? <p>{summary.records} vendor records · {summary.validation.issues.length} warnings</p>
          : <p>No data yet.</p>}
        <button onClick={loadSample} disabled={busy}>Load demo data</button>
      </section>
      <section>
        <h3>Upload vendor records</h3>
        <p className="hint">Vendors fill the standard form and email it. Upload it here every time parts come back from a vendor.</p>
        {FILES.map((f) => (
          <div key={f.kind} className="upload-row">
            <span>{f.label}</span>
            <a href={`./templates/${f.kind}_template.csv`} download>Template</a>
            <input type="file" accept=".csv" disabled={busy} onChange={(e) => upload(f.kind, e.target.files[0])} />
          </div>
        ))}
        <h3>MES files</h3>
        <p className="hint">Attach the 3 MES exports for the affected LOTs to each case issue. TraceGap reads them from the issue. Templates:{' '}
          {MES_TEMPLATES.map((t, i) => <span key={t.kind}>{i ? ' · ' : ''}<a href={`./templates/${t.kind}_template.csv`} download>{t.label}</a></span>)}
        </p>
        <p className="hint">Demo MES files (attach these 3 to a test case):{' '}
          {MES_TEMPLATES.map((t, i) => <span key={t.kind}>{i ? ' · ' : ''}<a href={`./samples/${t.kind}.csv`} download>{t.kind}.csv</a></span>)}
          {' · '}<a href="./samples/mes_shipments_with_error.csv" download>file with an error</a>
        </p>
        {result && (
          <div className={`msg ${result.ok ? 'ok' : 'error'}`}>
            {result.ok ? `Saved ${result.rows} rows.` : 'Not saved. Fix the errors below.'}
            <ul>{(result.issues ?? []).map((i, k) => <li key={k}>{i.level}{i.row ? ` row ${i.row}` : ''}: {i.message}</li>)}</ul>
          </div>
        )}
      </section>
      <section>
        <h3>Task owners by role</h3>
        <p className="hint">TraceGap assigns each action sub-task to the owner of its role. Jira emails them. Empty = the person who creates the sub-tasks.</p>
        {roleData && Object.entries(roleData.roleLabels).map(([role, label]) => (
          <div key={role} className="upload-row">
            <span>{label} {role === 'sales' ? '(customer containment)' : role === 'purchasing' ? '(vendor quarantine)' : '(warehouse, missing qty)'}</span>
            <select value={roles[role]?.accountId ?? ''} onChange={(e) => pickRole(role, e.target.value)}>
              <option value="">– not set –</option>
              {roleData.users.map((u) => <option key={u.accountId} value={u.accountId}>{u.displayName}</option>)}
            </select>
          </div>
        ))}
        <button onClick={saveRolesNow}>Save owners</button> {rolesSaved && <span className="hint">Saved ✓</span>}
      </section>
    </div>
  );
}
