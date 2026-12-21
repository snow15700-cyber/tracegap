// 저장된 업체 기록 목록 표 + CSV 내려받기 (전역 페이지)
import { useEffect, useMemo, useState } from 'react';
import { invoke } from '@forge/bridge';

// 표에 보여 줄 열 (나머지 열은 CSV 내려받기에만 들어가요)
const SHOWN = [
  ['vendor', 'Vendor'], ['process', 'Process'], ['in_lot', 'LOT'], ['in_sub_batch', 'In sub-batch'],
  ['out_batch', 'Batch'], ['out_basket', 'Basket'], ['qty_in', 'Qty in'], ['qty_out', 'Qty out'],
  ['qty_scrap', 'Scrap'], ['date', 'Date'], ['inspection', 'Inspection'], ['note', 'Note'],
];

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(columns, rows) {
  const lines = [[...columns, 'warnings'].map(csvCell).join(',')];
  for (const r of rows) lines.push([...columns.map((c) => r[c]), r._warnings.join(' | ')].map(csvCell).join(','));
  return lines.join('\r\n');
}

export default function VendorRecords({ reloadKey }) {
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('');
  const [onlyWarn, setOnlyWarn] = useState(false);
  const load = () => invoke('listVendorRecords').then(setData).catch((e) => setData({ error: e.message, rows: [] }));
  useEffect(() => { load(); }, [reloadKey]);

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (data?.rows ?? []).filter((r) =>
      (!onlyWarn || r._warnings.length) &&
      (!q || Object.values(r).some((v) => String(v).toLowerCase().includes(q))));
  }, [data, filter, onlyWarn]);

  // 엑셀에서 한글이 깨지지 않게 BOM(\uFEFF)을 앞에 붙여요
  const csvHref = data?.rows?.length
    ? `data:text/csv;charset=utf-8,${encodeURIComponent('\uFEFF' + toCsv(data.columns, rows))}`
    : null;
  const vendors = new Set((data?.rows ?? []).map((r) => r.vendor)).size;
  const warnRows = (data?.rows ?? []).filter((r) => r._warnings.length).length;
  const up = data?.lastUpload;

  return (
    <section>
      <h3>Stored vendor records</h3>
      <p className="hint">
        Saved in TraceGap's app storage on Atlassian Cloud. Each upload adds to this list.
        {up && <> Last upload: {up.fileName ?? 'file'} on {new Date(up.at).toLocaleString()}
          {up.replace ? ` (replaced all, ${up.rows} rows)` : up.added != null ? ` (${up.added} new, ${up.updated} updated, ${up.unchanged} already stored)` : ` (${up.rows} rows)`}.</>}
      </p>
      {data?.error && <div className="msg error">{data.error}</div>}
      {data && !data.rows.length && !data.error && <p>No vendor records stored yet.</p>}
      {data?.rows?.length > 0 && (
        <>
          <p>{data.rows.length} rows · {vendors} vendors · <span className={warnRows ? 'warn-text' : ''}>{warnRows} rows with warnings</span></p>
          {data.general.length > 0 && (
            <div className="msg warn">
              Checks against MES data:
              <ul>{data.general.map((g, k) => <li key={k}>{g}</li>)}</ul>
            </div>
          )}
          <div className="row">
            <input type="search" placeholder="Filter (vendor, LOT, batch…)" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <label className="hint"><input type="checkbox" checked={onlyWarn} onChange={(e) => setOnlyWarn(e.target.checked)} /> Only rows with warnings</label>
          </div>
          <div className="table-scroll">
            <table>
              <thead><tr><th>Row</th>{SHOWN.map(([, label]) => <th key={label}>{label}</th>)}<th>Warnings</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._row} className={r._warnings.length ? 'row-warn' : ''}>
                    <td className="hint">{r._row}</td>
                    {SHOWN.map(([key]) => <td key={key}>{r[key] || '–'}</td>)}
                    <td className={r._warnings.length ? 'warn-text' : 'st-done'}>{r._warnings.length ? r._warnings.join('; ') : '✓'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length < data.rows.length && <p className="hint">Showing {rows.length} of {data.rows.length} rows.</p>}
        </>
      )}
      <div className="row">
        <button className="secondary" onClick={load}>Refresh</button>
        {csvHref && <a className="btn-link" href={csvHref} download="tracegap_vendor_records.csv">Download CSV{rows.length < (data?.rows?.length ?? 0) ? ' (filtered)' : ''}</a>}
      </div>
    </section>
  );
}
