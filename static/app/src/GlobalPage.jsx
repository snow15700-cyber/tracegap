// TraceGap 전역 앱 (Jira 상단 메뉴 > 앱 > TraceGap)
// 화면 4개: Data Health(기본) · Import & Validate · Vendor Records · Settings
import { useEffect, useState } from 'react';
import { invoke, router } from '@forge/bridge';
import VendorRecords from './VendorRecords.jsx';
import { filterMemberOptions, sameOwners } from './ui-state.js';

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
const STAGES = [['awaiting', 'Awaiting cause'], ['preparing', 'Ready to start actions'], ['progress', 'Actions in progress'], ['ready', 'Ready to close'], ['closed', 'Closed']];
const STAGE_LABEL = Object.fromEntries(STAGES);
const STAGE_LOZENGE = { awaiting: 'moved', preparing: 'moved', progress: 'inprogress', ready: 'success', closed: '' };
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
      <nav className="tabs app-nav" aria-label="TraceGap pages">
        {VIEWS.map(([k, label]) => (
          <button key={k} className={`tab ${view === k ? 'active' : ''}`} aria-current={view === k ? 'page' : undefined} onClick={() => go(k)}>{label}</button>
        ))}
      </nav>
      {setup && !setup.ready && view !== 'settings' && (
        <div className="msg warn">Setup needed: {setup.items.filter((i) => !i.optional && i.ok === false).length} item(s) to fix. <button className="linkish" onClick={() => go('settings')}>Open Settings</button></div>
      )}
      {view === 'health' && <DataHealth summary={summary} cases={cases} go={go} reload={() => { refreshData(); loadCases(); }} />}
      {view === 'import' && <ImportValidate onSaved={() => { refreshData(); loadSetup(); }} go={go} />}
      {view === 'records' && <VendorRecords key={`vr-${warnOnly}`} reloadKey={dataVersion} warnOnly={warnOnly} />}
      {view === 'settings' && <Settings setup={setup} loadSetup={loadSetup}  />}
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
          <small className="hint">{summary.loaded ? `${summary.vendors} vendors · MES data is case-specific` : 'Import vendor records first'}</small>
        </div>
        <div className={`card ${issues.length ? 'c-progress' : 'c-ready'}`}>
          <span className="hint">Link / quantity warnings</span>
          <b>{summary.loaded ? issues.length : '–'}</b>
          <small className="hint">{summary.loaded ? `${errors} errors · ${issues.length - errors} warnings` : ' '}</small>
        </div>
        <div className="card">
          <span className="hint">Open cases</span>
          <b>{cases ? open.length : '…'}</b>
          <small className="hint">{STAGES.filter(([k])=>k!=='closed').map(([k, l]) => `${rows.filter((c) => c.stage === k).length} ${l.toLowerCase()}`).join(' · ')}</small>
        </div>
      </div>

      {!summary.loaded && (
        <div className="msg info">
          <b>No data yet.</b> <button className="linkish" onClick={() => go('import')}>Import vendor records</button>.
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
  const [pending, setPending] = useState(null);
  const upload = async (kind, file) => {
    if (!file) return;
    setBusy(true); setPending(null); setResult(null);
    try {
      const text = await file.text();
      const request = { kind, text, fileName: file.name, replace: replaceAll };
      const preview = await invoke('uploadCsv', { ...request, dryRun: true });
      setResult({ ...preview, fileName: file.name });
      if (preview.ok) setPending(request);
    } catch (e) { setResult({ kind, ok: false, issues: [{ level: 'error', message: e.message }] }); }
    finally { setBusy(false); }
  };
  const apply = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      const r = await invoke('uploadCsv', pending);
      setResult({ ...r, fileName: pending.fileName });
      if (r.saved) { setPending(null); setReplaceAll(false); onSaved(); }
    } catch (e) { setResult({ ok: false, issues: [{ level: 'error', message: e.message }] }); }
    finally { setBusy(false); }
  };
  const issues = result?.issues ?? [];
  const errs = issues.filter((i) => i.level === 'error');
  const warns = issues.filter((i) => i.level !== 'error');
  return (
    <section>
      <h3>Vendor records</h3>
      <p className="hint">Vendors fill the standard form and email it back. Upload it when parts come back from a vendor. Review the validation result, then apply the import. New rows are added; a row with the same vendor, process, LOT, sub-batch, batch, basket and sent-to replaces the old one.</p>
      {FILES.map((f) => (
        <div key={f.kind} className="upload-row">
          <span>{f.label}</span>
          <a href={`./templates/${f.kind}_template.csv`} download>Download template</a>
          <input type="file" accept=".csv" aria-label="Choose vendor records file" disabled={busy} onChange={(e) => { upload(f.kind, e.target.files[0]); e.target.value = ''; }} />
        </div>
      ))}
      <label className="hint"><input type="checkbox" checked={replaceAll} disabled={busy || !!pending} onChange={(e) => setReplaceAll(e.target.checked)} /> Replace all stored records with the next file (for a full corrected list)</label>
      {busy && <p className="hint">Checking file…</p>}
      {result && (
        <div className={`msg ${result.ok ? 'ok' : 'error'}`}>
          <b>{result.fileName ? `${result.fileName}: ` : ''}{result.ok ? (result.saved ? 'Saved.' : 'Validated — not saved yet.') : 'Not saved. Fix the errors below and upload again.'}</b>
          {result.ok && (
            <div>{result.replace
              ? `${result.saved ? 'Replaced' : 'Will replace'} all records with ${result.rows} rows.`
              : `${result.added ?? result.rows} new · ${result.updated ?? 0} updated · ${result.unchanged ?? 0} already stored · total ${result.total ?? '–'} rows.`}</div>
          )}
          <div className="hint">Errors: {errs.length} · Warnings: {warns.length}</div>
          {issues.length > 0 && (
            <details open={!result.ok}>
              <summary>See rows</summary>
              <ul>{issues.map((i, k) => <li key={k} className={i.level === 'error' ? 'bad-text' : 'warn-text'}>{i.level === 'error' ? 'Error' : 'Warning'}{i.row ? ` · row ${i.row}` : ''}: {i.message}</li>)}</ul>
            </details>
          )}
          {pending && result.ok && <div className="row">
            {pending.replace && <strong className="warn-text">This will replace ALL stored vendor records.</strong>}
            <button disabled={busy} onClick={apply}>{pending.replace ? 'Confirm replacement' : 'Apply import'}</button>
            <button className="secondary" disabled={busy} onClick={() => { setPending(null); setResult(null); }}>Cancel</button>
          </div>}
          {result.saved && <button className="secondary small" onClick={() => go('health')}>Go to Data Health</button>}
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
function Settings({ setup, loadSetup }) {
  const [spaces,setSpaces] = useState(null);
  const [spaceKey,setSpaceKey] = useState('');
  const [roleData,setRoleData] = useState(null);
  const [roles,setRoles] = useState({});
  const [rolesSaved,setRolesSaved] = useState(false);
  const [who,setWho] = useState('');
  const [loading,setLoading] = useState(false);
  const [roleError,setRoleError] = useState('');
  const [savingRoles,setSavingRoles] = useState(false);
  const setResult = r => {
    setRoleData(r);
    setRoles(Object.fromEntries(Object.keys(r.roleLabels).map(k => [k,r.roles?.[k] ?? null])));
  };
  const loadMembers = async key => {
    setSpaceKey(key); setRoleData(null); setRoles({}); setRolesSaved(false); setWho(''); setRoleError('');
    if (!key) return;
    setLoading(true);
    try { setResult(await invoke('getRoleSettings',{spaceKey:key})); }
    catch(e) { setRoleError(e.message ?? String(e)); }
    finally { setLoading(false); }
  };
  const loadSpaces = async () => {
    setLoading(true); setRoleError('');
    try {
      const r=await invoke('getRoleSettings');
      setSpaces(r.spaces ?? []);
      if(r.spaceKey) await loadMembers(r.spaceKey);
    } catch(e) { setRoleError(e.message ?? String(e)); }
    finally { setLoading(false); }
  };
  useEffect(()=>{loadSpaces();},[]);
  const pickRole = (role,accountId) => {
    const u=roleData.users.find(p=>p.accountId===accountId);
    setRoles(old=>({...old,[role]:u??null})); setRolesSaved(false);
  };
  const invalidRoles = roleData ? Object.keys(roleData.roleLabels).filter(k=>roles[k]?.accountId&&!roleData.users.some(u=>u.accountId===roles[k].accountId)) : [];
  const saveRolesNow=async()=>{
    if(!roleData||invalidRoles.length)return;
    setSavingRoles(true);setRoleError('');setRolesSaved(false);
    try {
      await invoke('saveRoleSettings',{spaceKey,roles});
      const r=await invoke('getRoleSettings',{spaceKey});
      if(!sameOwners(roles,r.roles,Object.keys(roleData.roleLabels)) || r.configuredSpaceKey!==spaceKey) throw Error('Saved owner settings could not be verified. Reload and check.');
      setResult(r);setRolesSaved(true);loadSetup();
    } catch(e){setRoleError(e.message??String(e));}
    finally{setSavingRoles(false);}
  };

  return (
    <section>
      <h3>Setup check {setup ? (setup.ready ? <span className="st-done">✓ required data and fields found</span> : <span className="warn-text">– action needed</span>) : ''}</h3>
      {setup ? (
        <div className="table-scroll">
          <table className="setup-table">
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

      <h3>Default action owners</h3>
      <p className="hint">Select the case space. Choose directly registered Jira members by name or from the list. Manage membership in Jira Space settings → Access, not in TraceGap.</p>
      <div className="row owner-search">
        <label>Space <select aria-label="Quality case space" value={spaceKey} disabled={loading||savingRoles||!spaces} onChange={e=>loadMembers(e.target.value)}>
          <option value="">Select a space</option>
          {(spaces??[]).map(p=><option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
        </select></label>
        <button className="secondary" disabled={loading||savingRoles} onClick={()=>spaceKey?loadMembers(spaceKey):loadSpaces()}>{loading?'Loading…':'Refresh members'}</button>
      </div>
      {roleData && <>
        <p className="hint">{roleData.space.name}: {roleData.users.length} active, directly registered people. Not set = the person creating the actions.</p>
        {!!roleData.groupActors && <p className="hint">Group-only access is not included. To appear here, a person must be added directly to a space role.</p>}
        {roleData.configuredSpaceKey && roleData.configuredSpaceKey!==spaceKey && <p className="msg warn">Saving will replace the default owner configuration for {roleData.configuredSpaceKey} with {spaceKey}.</p>}
        {!roleData.users.length && <p className="msg warn">No eligible direct members found. Check the Jira space Access page, then refresh members.</p>}
        <label className="hint">Find a member <input type="search" placeholder="Search by name (optional)" value={who} disabled={savingRoles} onChange={e=>setWho(e.target.value)}/></label>
        {Object.entries(roleData.roleLabels).map(([role,label])=>{
          const options=filterMemberOptions(roleData.users,roles[role],who);
          const stale=invalidRoles.includes(role);
          return <div key={role} className="upload-row owner-row">
            <span>{label} {role === 'sales' ? '(customer containment)' : role === 'purchasing' ? '(vendor quarantine, CAPA)' : '(warehouse, missing qty, verification)'}</span>
            <select aria-label={`${label} owner`} value={roles[role]?.accountId??''} disabled={savingRoles} onChange={e=>pickRole(role,e.target.value)}>
              <option value="">– not set –</option>
              {stale&&<option value={roles[role].accountId} disabled>Previously saved: {roles[role].displayName} (not a member)</option>}
              {options.map(u=><option key={u.accountId} value={u.accountId}>{u.displayName}</option>)}
            </select>
            {stale&&<small className="warn-text">Choose an active member or clear this owner.</small>}
          </div>;
        })}
      </>}
      <button onClick={saveRolesNow} disabled={!roleData||savingRoles||loading||!!invalidRoles.length}>{savingRoles?'Saving…':'Save owners'}</button> {rolesSaved&&<span className="st-done" role="status">Saved and verified ✓</span>}
      {roleError&&<p className="msg error" role="alert">{roleError}</p>}
      <p className="hint">Blank file templates are in Import &amp; Validate.</p>
    </section>
  );
}
