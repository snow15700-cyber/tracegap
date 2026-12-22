// TraceGap 전역 앱 (Jira 상단 메뉴 > 앱 > TraceGap)
// 화면 4개: Data Health(기본) · Import & Validate · Vendor Records · Settings
import { useEffect, useState } from 'react';
import { invoke, router } from '@forge/bridge';
import VendorRecords from './VendorRecords.jsx';

// 업체 기록만 여기에 올려요 (계속 쌓이는 자료). MES 파일은 사건 이슈마다 첨부해요.
const FILES = [{ kind: 'vendor_records', label: 'Vendor records (standard form)' }];
const MES_TEMPLATES = [
  { kind: 'mes_lots', label: 'MES lots' },
  { kind: 'mes_outsourcing', label: 'MES outsourcing' },
  { kind: 'mes_shipments', label: 'MES shipments' },
];
const VIEWS = [['health', 'Data Health'], ['import', 'Import & Validate'], ['records', 'Vendor Records'], ['settings', 'Settings']];

// 경고 종류 이름
const ISSUE_LABEL = {
  required: 'Missing required value', process: 'Unknown process', qty_mismatch: 'Quantity does not add up',
  broken_link: 'Broken link to previous step', commingled: 'Different LOTs mixed', broken_point: 'MES and vendor records disagree',
};
const STAGES = [['awaiting', 'Awaiting cause'], ['progress', 'Actions in progress'], ['ready', 'Ready to close'], ['closed', 'Closed']];
const STAGE_LABEL = Object.fromEntries(STAGES);
const STAGE_LOZENGE = { awaiting: 'moved', progress: 'inprogress', ready: 'success', closed: '' };
const openJql = (jql) => router.open(`/issues/?jql=${encodeURIComponent(jql)}`);

export default function GlobalPage() {
  const [view, setView] = useState('health');
  const [warnOnly, setWarnOnly] = useState(false); // Data Health에서 "View records"로 오면 경고만
  const [summary, setSummary] = useState(null);
  const [dataVersion, setDataVersion] = useState(0); // 바뀌면 업체 기록 표를 다시 읽어요
  const [setup, setSetup] = useState(null);
  const [cases, setCases] = useState(null);

  const refreshData = () => { setDataVersion((v) => v + 1); return invoke('getDataSummary').then(setSummary).catch(() => setSummary({ loaded: false })); };
  const loadSetup = () => invoke('setupCheck').then(setSetup).catch(() => setSetup(null));
  const loadCases = () => invoke('listCases').then(setCases).catch((e) => setCases({ error: e.message, rows: [] }));
  useEffect(() => { refreshData(); loadSetup(); loadCases(); }, []);

  const go = (v, opts = {}) => { setWarnOnly(!!opts.warnOnly); setView(v); };

  return (
    <div className="page">
      <h2>TraceGap</h2>
      <nav className="tabs app-nav" aria-label="TraceGap pages">
        {VIEWS.map(([k, label]) => (
          <button key={k} className={`tab ${view === k ? 'active' : ''}`} aria-current={view === k ? 'page' : undefined} onClick={() => go(k)}>{label}</button>
        ))}
      </nav>
      {setup && !setup.ready && view !== 'settings' && (
        <div className="msg warn">Setup needed: {setup.items.filter((i) => !i.optional && i.ok === false).length} item(s) to fix. <button className="linkish" onClick={() => go('settings')}>Open Settings</button></div>
      )}
      {view === 'health' && <DataHealth summary={summary} cases={cases} go={go} reload={() => { refreshData(); loadCases(); }} />}
      {view === 'import' && <ImportValidate onSaved={refreshData} go={go} />}
      {view === 'records' && <VendorRecords key={`vr-${warnOnly}`} reloadKey={dataVersion} warnOnly={warnOnly} />}
      {view === 'settings' && <Settings setup={setup} loadSetup={loadSetup} onDemoLoaded={refreshData} />}
    </div>
  );
}

// ── 1. Data Health: 데이터가 준비됐는지, 무엇을 고쳐야 하는지 ──
function DataHealth({ summary, cases, go, reload }) {
  if (!summary) return <section><p>Loading…</p></section>;
  const issues = summary.validation?.issues ?? [];
  const errors = issues.filter((i) => i.level === 'error').length;
  // 경고를 종류별로 묶기
  const groups = Object.values(issues.reduce((acc, i) => {
    const g = acc[i.code] ?? (acc[i.code] = { code: i.code, level: i.level, count: 0, example: i.message });
    g.count += 1; if (i.level === 'error') g.level = 'error';
    return acc;
  }, {}));
  const rows = cases?.rows ?? [];
  const open = rows.filter((c) => c.stage !== 'closed');
  const jql = cases?.jql ?? 'labels = tracegap';
  return (
    <section>
      <div className="cards">
        <div className={`card ${summary.loaded ? '' : 'c-wait'}`}>
          <span className="hint">Vendor data</span>
          <b>{summary.loaded ? `${summary.records} records` : 'No data yet'}</b>
          <small className="hint">{summary.loaded ? `${summary.lots} LOTs · ${summary.shipments} shipments in MES reference` : 'Import vendor records first'}</small>
        </div>
        <div className={`card ${issues.length ? 'c-progress' : 'c-ready'}`}>
          <span className="hint">Link / quantity warnings</span>
          <b>{summary.loaded ? issues.length : '–'}</b>
          <small className="hint">{summary.loaded ? `${errors} errors · ${issues.length - errors} warnings` : ' '}</small>
        </div>
        <div className="card">
          <span className="hint">Open cases</span>
          <b>{cases ? open.length : '…'}</b>
          <small className="hint">{STAGES.slice(0, 3).map(([k, l]) => `${rows.filter((c) => c.stage === k).length} ${l.toLowerCase()}`).join(' · ')}</small>
        </div>
      </div>

      {!summary.loaded && (
        <div className="msg info">
          <b>No data yet.</b> <button className="linkish" onClick={() => go('import')}>Import vendor records</button> or load the demo data in <button className="linkish" onClick={() => go('settings')}>Settings</button>.
        </div>
      )}

      {groups.length > 0 && (
        <>
          <h3>Warnings to review</h3>
          <div className="table-scroll">
            <table>
              <thead><tr><th>Type</th><th>Level</th><th className="num">Count</th><th>Example</th><th></th></tr></thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.code}>
                    <td>{ISSUE_LABEL[g.code] ?? g.code}</td>
                    <td><span className={`lozenge ${g.level === 'error' ? 'removed' : 'moved'}`}>{g.level === 'error' ? 'Error' : 'Warning'}</span></td>
                    <td className="num">{g.count}</td>
                    <td className="hint">{g.example}</td>
                    <td><button className="secondary small" onClick={() => go('records', { warnOnly: true })}>View records</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">Some warnings are expected: they show where the trace really breaks (for example a rejoined batch or a missing vendor record).</p>
        </>
      )}

      <h3>Cases</h3>
      <p className="hint">
        Case work is managed in Jira. <button className="linkish" onClick={() => openJql(jql)}>Open cases in Jira</button>
        {' · '}<button className="linkish" onClick={() => openJql(`${jql} AND statusCategory != Done`)}>Open cases only</button>
      </p>
      {cases?.error && <div className="msg error">{cases.error}</div>}
      {rows.length > 0 && (
        <details>
          <summary className="hint">Show TraceGap numbers for {rows.length} case(s)</summary>
          <div className="table-scroll">
            <table>
              <thead><tr><th>Case</th><th>Stage</th><th>Cause batch</th><th className="num">Suspect</th><th className="num">Unverified</th><th>Follow-up</th></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.key}>
                    <td><button className="linkish" onClick={() => router.open(`/browse/${c.key}`)}><b>{c.key}</b></button> {c.summary}</td>
                    <td><span className={`lozenge ${STAGE_LOZENGE[c.stage]}`}>{STAGE_LABEL[c.stage]}</span></td>
                    <td>{c.cause ?? '–'}</td>
                    <td className="num">{c.suspectQty == null ? '–' : c.suspectQty.toLocaleString('en-US')}</td>
                    <td className={`num ${c.unverified ? 'warn-text' : ''}`}>{c.unverified == null ? '–' : c.unverified.toLocaleString('en-US')}</td>
                    <td>{[c.capaKey && `CAPA ${c.capaKey}`, c.linked?.length && `linked ${c.linked.join(', ')}`].filter(Boolean).join(' · ') || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <div className="row"><button className="secondary" onClick={reload}>Refresh</button></div>
    </section>
  );
}

// ── 2. Import & Validate: 업체 기록 올리기 + 검증 결과 ──
function ImportValidate({ onSaved, go }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [replaceAll, setReplaceAll] = useState(false); // 체크하면 저장된 업체 기록 전체를 이 파일로 바꿔요
  const upload = async (kind, file) => {
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      setResult({ kind, fileName: file.name, ...(await invoke('uploadCsv', { kind, text, fileName: file.name, replace: replaceAll })) });
      setReplaceAll(false);
      onSaved();
    } catch (e) { setResult({ kind, ok: false, issues: [{ level: 'error', message: e.message }] }); }
    finally { setBusy(false); }
  };
  const issues = result?.issues ?? [];
  const errs = issues.filter((i) => i.level === 'error');
  const warns = issues.filter((i) => i.level !== 'error');
  return (
    <section>
      <h3>Vendor records</h3>
      <p className="hint">Vendors fill the standard form and email it back. Upload it every time parts come back from a vendor. TraceGap checks the file first and saves it only if there are no errors. New rows are added; a row with the same vendor, process, LOT, sub-batch, batch, basket and sent-to replaces the old one.</p>
      {FILES.map((f) => (
        <div key={f.kind} className="upload-row">
          <span>{f.label}</span>
          <a href={`./templates/${f.kind}_template.csv`} download>Download template</a>
          <input type="file" accept=".csv" aria-label="Choose vendor records file" disabled={busy} onChange={(e) => { upload(f.kind, e.target.files[0]); e.target.value = ''; }} />
        </div>
      ))}
      <label className="hint"><input type="checkbox" checked={replaceAll} onChange={(e) => setReplaceAll(e.target.checked)} /> Replace all stored records with the next file (for a full corrected list)</label>
      {busy && <p className="hint">Checking file…</p>}
      {result && (
        <div className={`msg ${result.ok ? 'ok' : 'error'}`}>
          <b>{result.fileName ? `${result.fileName}: ` : ''}{result.ok ? 'Saved.' : 'Not saved. Fix the errors below and upload again.'}</b>
          {result.ok && (
            <div>{result.replace
              ? `Replaced all records with ${result.rows} rows.`
              : `${result.added ?? result.rows} new · ${result.updated ?? 0} updated · ${result.unchanged ?? 0} already stored · total ${result.total ?? '–'} rows.`}</div>
          )}
          <div className="hint">Errors: {errs.length} · Warnings: {warns.length}</div>
          {issues.length > 0 && (
            <details open={!result.ok}>
              <summary>See rows</summary>
              <ul>{issues.map((i, k) => <li key={k} className={i.level === 'error' ? 'bad-text' : 'warn-text'}>{i.level === 'error' ? 'Error' : 'Warning'}{i.row ? ` · row ${i.row}` : ''}: {i.message}</li>)}</ul>
            </details>
          )}
          {result.ok && <button className="secondary small" onClick={() => go('health')}>Go to Data Health</button>}
        </div>
      )}

      <h3>MES files</h3>
      <p className="hint">MES exports are not uploaded here. Attach the 3 MES files for the affected LOTs to each case issue; TraceGap reads them from the issue.</p>
      <p>Templates:{' '}
        {MES_TEMPLATES.map((t, i) => <span key={t.kind}>{i ? ' · ' : ''}<a href={`./templates/${t.kind}_template.csv`} download>{t.label}</a></span>)}
      </p>
    </section>
  );
}

// ── 3. Settings: 설정 점검, 역할별 담당자, 시연 자료 ──
function Settings({ setup, loadSetup, onDemoLoaded }) {
  const [roleData, setRoleData] = useState(null);
  const [roles, setRoles] = useState({});
  const [rolesSaved, setRolesSaved] = useState(false);
  const [who, setWho] = useState(''); // 사람 이름 거르기 (데모 사이트는 가짜 사용자가 많아요)
  const [busy, setBusy] = useState(false);
  const [demoDone, setDemoDone] = useState(false);
  useEffect(() => { invoke('getRoleSettings').then((r) => { setRoleData(r); setRoles(r.roles ?? {}); }); }, []);
  const pickRole = (role, accountId) => {
    const u = roleData.users.find((x) => x.accountId === accountId);
    setRoles((r) => ({ ...r, [role]: u ?? null })); setRolesSaved(false);
  };
  const saveRolesNow = async () => { await invoke('saveRoleSettings', { roles }); setRolesSaved(true); loadSetup(); };
  const loadSample = async () => { setBusy(true); try { await invoke('loadSampleData'); setDemoDone(true); onDemoLoaded(); loadSetup(); } finally { setBusy(false); } };

  return (
    <section>
      <h3>Setup check {setup ? (setup.ready ? <span className="st-done">✓ ready</span> : <span className="warn-text">– action needed</span>) : ''}</h3>
      {setup ? (
        <div className="table-scroll">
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
        </div>
      ) : <p className="hint">Loading…</p>}
      <button className="secondary" onClick={loadSetup}>Check again</button>

      <h3>Task owners by role</h3>
      <p className="hint">TraceGap assigns each action sub-task to the owner of its role, and Jira emails them. Empty = the person who creates the sub-tasks.</p>
      <label className="hint">Find a person <input type="search" aria-label="Filter people" placeholder="Type a name…" value={who} onChange={(e) => setWho(e.target.value)} /></label>
      {roleData && Object.entries(roleData.roleLabels).map(([role, label]) => (
        <div key={role} className="upload-row">
          <span>{label} {role === 'sales' ? '(customer containment)' : role === 'purchasing' ? '(vendor quarantine, CAPA)' : '(warehouse, missing qty, verification)'}</span>
          <select aria-label={`${label} owner`} value={roles[role]?.accountId ?? ''} onChange={(e) => pickRole(role, e.target.value)}>
            <option value="">– not set –</option>
            {roleData.users
              .filter((u) => u.accountId === roles[role]?.accountId || !who.trim() || u.displayName.toLowerCase().includes(who.trim().toLowerCase()))
              .map((u) => <option key={u.accountId} value={u.accountId}>{u.displayName}{u.me ? " (me)" : ""}</option>)}
          </select>
        </div>
      ))}
      <button onClick={saveRolesNow}>Save owners</button> {rolesSaved && <span className="hint">Saved ✓</span>}

      <h3>Templates</h3>
      <p>
        <a href="./templates/vendor_records_template.csv" download>Vendor records form</a>
        {MES_TEMPLATES.map((t) => <span key={t.kind}> · <a href={`./templates/${t.kind}_template.csv`} download>{t.label}</a></span>)}
      </p>

      <h3>Demo resources</h3>
      <p className="hint">For testing and demos only. Kept apart from real data.</p>
      <div className="upload-row">
        <span>Demo vendor records (3 vendors, bolt scenario)</span>
        <button onClick={loadSample} disabled={busy}>{busy ? 'Loading…' : 'Load demo data'}</button>
        {demoDone && <span className="hint">Loaded ✓ (loading again replaces it, no duplicates)</span>}
      </div>
      <p>Demo MES files to attach to a test case:{' '}
        {MES_TEMPLATES.map((t, i) => <span key={t.kind}>{i ? ' · ' : ''}<a href={`./samples/${t.kind}.csv`} download>{t.kind}.csv</a></span>)}
        {' · '}<a href="./samples/mes_shipments_with_error.csv" download>file with an error</a>
      </p>
    </section>
  );
}
