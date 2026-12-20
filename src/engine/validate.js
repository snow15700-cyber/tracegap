// 업로드 검사 (기획서 5장): 업체 기록 CSV를 올릴 때 확인해요.
import { refOf } from './model.js';

const REQUIRED = ['vendor', 'process', 'in_lot', 'out_batch', 'qty_in', 'qty_out', 'date'];

export function validateVendorUpload(rawRows, ds) {
  const issues = [];
  const order = ds.config.processes.map((p) => p.id);
  rawRows.forEach((r, i) => {
    const row = i + 2; // 엑셀에서 보이는 줄 번호 (1줄 = 제목)
    const missing = REQUIRED.filter((k) => !String(r[k] ?? '').trim());
    if (missing.length) issues.push({ row, level: 'error', code: 'required', message: `Missing: ${missing.join(', ')}` });
  });
  ds.records.forEach((r, i) => {
    const row = i + 2;
    const idx = order.indexOf(r.process);
    if (idx < 0) issues.push({ row, level: 'error', code: 'process', message: `Unknown process "${r.process}"` });
    if (r.sentTo !== 'VENDOR_HOLD' && r.qtyIn !== r.qtyOut + r.qtyScrap) {
      issues.push({ row, level: 'warn', code: 'qty_mismatch', message: `qty_in ${r.qtyIn} ≠ qty_out ${r.qtyOut} + qty_scrap ${r.qtyScrap}` });
    }
    if (ds.lots.length && !ds.lots.some((l) => l.lot === r.lot)) {
      issues.push({ row, level: 'error', code: 'broken_link', message: `LOT ${r.lot} is not in MES` });
    }
    if (idx > 0) {
      if (r.inSubs.length === 0) issues.push({ row, level: 'error', code: 'broken_link', message: 'in_sub_batch is empty (which basket/batch came in?)' });
      for (const sub of r.inSubs) {
        const prev = ds.records.some((p) => p.process === order[idx - 1] && p.lot === r.lot && refOf(p) === sub);
        if (!prev) issues.push({ row, level: 'error', code: 'broken_link', message: `${r.lot} ${sub} not found in ${order[idx - 1]} records` });
      }
    }
    if (r.commingled) issues.push({ row, level: 'warn', code: 'commingled', message: 'Different LOTs mixed (ISO 16426 5.3)' });
  });
  // MES 수량과 비교
  for (const o of ds.outsourcing) {
    const recs = ds.records.filter((r) => r.lot === o.lot && r.process === o.process);
    if (!recs.length) { issues.push({ row: null, level: 'warn', code: 'broken_point', message: `${o.lot} ${o.process}: MES shows shipment to vendor but no vendor record` }); continue; }
    const vin = recs.reduce((s, r) => s + r.qtyIn, 0);
    const vout = recs.reduce((s, r) => s + r.qtyOut, 0);
    if (vin !== o.qtyOut) issues.push({ row: null, level: 'warn', code: 'broken_point', message: `${o.lot} ${o.process}: MES sent ${o.qtyOut}, vendor received ${vin}` });
    if (vout !== o.qtyIn) issues.push({ row: null, level: 'warn', code: 'broken_point', message: `${o.lot} ${o.process}: vendor passed on ${vout}, MES expected ${o.qtyIn}` });
  }
  return { ok: !issues.some((x) => x.level === 'error'), issues };
}
