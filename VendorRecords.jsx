// 저장된 업체 기록 표: 검색 · 필터 · 정렬 · 페이지 나누기 · 줄 상세 + CSV 내려받기 (전역 페이지)
import { useEffect, useMemo, useState } from 'react';
import { invoke } from '@forge/bridge';

// 표에 기본으로 보여 줄 열 (나머지는 줄을 누르면 상세에서 보여요)
const SHOWN = [
  ['vendor', 'Vendor'], ['process', 'Process'], ['in_lot', 'Input LOT'], ['out_batch', 'Output batch'], ['qty_out', 'Qty out', 'num'],
];
const NUMERIC = new Set(['qty_in', 'qty_out', 'qty_scrap']);
// 상세에서 보여 줄 칸 이름
const DETAIL_LABEL = {
  vendor: 'Vendor', process: 'Process', in_lot: 'Input LOT', in_sub_batch: 'Input sub-batch', out_batch: 'Output batch',
  out_basket: 'Output basket', qty_in: 'Qty in', qty_out: 'Qty out', qty_scrap: 'Qty scrap', sent_to: 'Sent to', date: 'Date',
  process_cond: 'Process conditions', reassembled_from: 'Reassembled from', commingled: 'Commingled', inspection: 'Inspection', note: 'Note',
};
const SEARCH_KEYS = ['vendor', 'process', 'in_lot', 'in_sub_batch', 'out_batch', 'out_basket'];

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(columns, rows) {
  const lines = [[...columns, 'warnings'].map(csvCell).join(',')];
  for (const r of rows) lines.push([...columns.map((c) => r[c]), r._warnings.join(' | ')].map(csvCell).join(','));
  return lines.join('\r\n');
}

const num = (v) => {
  const s = String(v ?? '').replace(/,/g, '').trim();
  const x = Number(s);
  return s !== '' && Number.isFinite(x) ? x : null;
};

export default function VendorRecords({ reloadKey, warnOnly = false }) {
  const [data, setData] = useState(null);
  const [query, setQuery] = useState('');
  const [process, setProcess] = useState('');
  const [vendor, setVendor] = useState('');
  const [onlyWarn, setOnlyWarn] = useState(warnOnly);
  const [sort, setSort] = useState({ key: null, dir: 1 });
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [openRow, setOpenRow] = useState(null);
  const load = () => invoke('listVendorRecords').then(setData).catch((e) => setData({ error: e.message, rows: [] }));
  useEffect(() => { load(); }, [reloadKey]);

  const all = data?.rows ?? [];
  const processes = useMemo(() => [...new Set(all.map((r) => r.process).filter(Boolean))].sort(), [all]);
  const vendors = useMemo(() => [...new Set(all.map((r) => r.vendor).filter(Boolean))].sort(), [all]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = all.filter((r) =>
      (!onlyWarn || r._warnings.length) &&
      (!process || r.process === process) &&
      (!vendor || r.vendor === vendor) &&
      (!q || SEARCH_KEYS.some((k) => String(r[k] ?? '').toLowerCase().includes(q))));
    if (sort.key) {
      const k = sort.key;
      out = [...out].sort((a, b) => {
        if (k === '_status') return (a._warnings.length - b._warnings.length) * sort.dir;
        if (NUMERIC.has(k)) return ((num(a[k]) ?? -Infinity) - (num(b[k]) ?? -Infinity)) * sort.dir;
        return String(a[k] ?? '').localeCompare(String(b[k] ?? ''), 'en', { numeric: true }) * sort.dir;
      });
    }
    return out;
  }, [all, query, process, vendor, onlyWarn, sort]);

  // 조건이 바뀌면 첫 페이지로
  useEffect(() => { setPage(0); setOpenRow(null); }, [query, process, vendor, onlyWarn, pageSize, reloadKey]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const pageRows = rows.slice(cur * pageSize, cur * pageSize + pageSize);
  const filtered = !!(query || process || vendor || onlyWarn);
  const clear = () => { setQuery(''); setProcess(''); setVendor(''); setOnlyWarn(false); };
  const toggleSort = (key) => setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: 1 }));
  const arrow = (key) => (sort.key === key ? (sort.dir > 0 ? ' ▲' : ' ▼') : '');
  const ariaSort = (key) => (sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none');
  const toggleRow = (r) => setOpenRow(openRow === r._row ? null : r._row);

  // 엑셀에서 한글이 깨지지 않게 BOM(\uFEFF)을 앞에 붙여요
  const csvHref = all.length ? `data:text/csv;charset=utf-8,${encodeURIComponent('\uFEFF' + toCsv(data.columns, rows))}` : null;
  const warnRows = all.filter((r) => r._warnings.length).length;
  const up = data?.lastUpload;
  const detail = openRow != null ? all.find((r) => r._row === openRow) : null;

  return (
    <section>
      <h3>Vendor records</h3>
      <p className="hint">
        Records uploaded from vendor forms, stored in TraceGap. Click a row to see all its fields.
        {up && <> Last upload: {up.fileName ?? 'file'} on {new Date(up.at).toLocaleString()}.</>}
      </p>
      {!data && <p>Loading…</p>}
      {data?.error && <div className="msg error">{data.error}</div>}
      {data && !all.length && !data.error && <p>No vendor records yet. Upload a file in <b>Import &amp; Validate</b>, or load demo data in <b>Settings</b>.</p>}
      {all.length > 0 && (
        <>
          <p>{all.length} rows · {vendors.length} vendors · <span className={warnRows ? 'warn-text' : ''}>{warnRows} rows with warnings</span></p>
          <div className="row filters">
            <input type="search" aria-label="Search" placeholder="Search vendor, process, LOT, batch…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select aria-label="Process" value={process} onChange={(e) => setProcess(e.target.value)}>
              <option value="">All processes</option>
              {processes.map((p) => <option key={p}>{p}</option>)}
            </select>
            <select aria-label="Vendor" value={vendor} onChange={(e) => setVendor(e.target.value)}>
              <option value="">All vendors</option>
              {vendors.map((v) => <option key={v}>{v}</option>)}
            </select>
            <label className="hint"><input type="checkbox" checked={onlyWarn} onChange={(e) => setOnlyWarn(e.target.checked)} /> Warnings only</label>
            {filtered && <button className="secondary small" onClick={clear}>Clear filters</button>}
          </div>
          <div className="table-scroll">
            <table className="records">
              <thead>
                <tr>
                  {SHOWN.map(([key, label, kind]) => (
                    <th key={key} className={kind === 'num' ? 'num' : ''} aria-sort={ariaSort(key)}>
                      <button className="th-sort" onClick={() => toggleSort(key)}>{label}{arrow(key)}</button>
                    </th>
                  ))}
                  <th aria-sort={ariaSort('_status')}><button className="th-sort" onClick={() => toggleSort('_status')}>Status{arrow('_status')}</button></th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <tr key={r._row} className={`clickable ${r._warnings.length ? 'row-warn' : ''} ${openRow === r._row ? 'row-selected' : ''}`}
                    tabIndex={0} aria-expanded={openRow === r._row} onClick={() => toggleRow(r)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleRow(r); } }}>
                    {SHOWN.map(([key, , kind]) => (
                      <td key={key} className={kind === 'num' ? 'num' : ''}>{kind === 'num' && num(r[key]) != null ? num(r[key]).toLocaleString('en-US') : (r[key] || '–')}</td>
                    ))}
                    <td>{r._warnings.length
                      ? <span className="lozenge moved">⚠ {r._warnings.length} warning{r._warnings.length > 1 ? 's' : ''}</span>
                      : <span className="lozenge success">✓ OK</span>}</td>
                  </tr>
                ))}
                {!pageRows.length && <tr><td colSpan={SHOWN.length + 1} className="hint">No rows match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
          {detail && (
            <div className="detail" role="region" aria-label={`Record row ${detail._row}`}>
              <div className="row between"><b>Row {detail._row} · {detail.vendor} · {detail.out_batch}</b><button className="secondary small" onClick={() => setOpenRow(null)}>Close</button></div>
              {detail._warnings.length > 0 && <div className="msg warn"><ul>{detail._warnings.map((w, k) => <li key={k}>{w}</li>)}</ul></div>}
              <dl className="kv">
                {(data.columns ?? Object.keys(DETAIL_LABEL)).map((c) => [
                  <dt key={`${c}-k`}>{DETAIL_LABEL[c] ?? c}</dt>,
                  <dd key={`${c}-v`}>{detail[c] || '–'}</dd>,
                ])}
              </dl>
            </div>
          )}
          <div className="row between pager">
            <span className="hint">{rows.length ? `${cur * pageSize + 1}–${Math.min(rows.length, cur * pageSize + pageSize)} of ${rows.length}` : '0 rows'}{filtered ? ` (filtered from ${all.length})` : ''}</span>
            <span className="row">
              <button className="secondary small" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Previous</button>
              <span className="hint">Page {cur + 1} / {pages}</span>
              <button className="secondary small" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Next</button>
              <select aria-label="Rows per page" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
                {[10, 20, 50].map((s) => <option key={s} value={s}>{s} / page</option>)}
              </select>
            </span>
          </div>
        </>
      )}
      <div className="row">
        <button className="secondary" onClick={load}>Refresh</button>
        {csvHref && <a className="btn-link" href={csvHref} download="tracegap_vendor_records.csv">Download CSV{filtered ? ' (filtered)' : ''}</a>}
      </div>
    </section>
  );
}
